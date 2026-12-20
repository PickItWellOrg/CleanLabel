import { createServerFn } from "@tanstack/react-start";
import {
	and,
	count,
	eq,
	ilike,
	inArray,
	isNotNull,
	isNull,
	sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "#/db";
import {
	categories,
	productCategories,
	productStores,
	products,
} from "#/db/app-schema";
import {
	buildProductTextSearchCondition,
	escapeLikePattern,
} from "#/db/search-helpers";
import {
	pageIndexSchema,
	pageSizeSchema,
	searchTextSchema,
} from "#/lib/input-limits";
import {
	invalidateCatalogCache,
	publicCatalogCache,
} from "#/lib/server-cache.server";
import { adminMiddleware } from "./auth-functions";
import { getBrowseExclusionCondition } from "./browse-filter.server";

const ACTIVE_CATEGORIES_CACHE_TTL_MS = 60_000;

const getCategoriesSchema = z.object({
	pageIndex: pageIndexSchema,
	pageSize: pageSizeSchema,
	globalFilter: searchTextSchema.optional(),
	kind: z.enum(["all", "main", "subcategory"]).optional(),
	parentId: z.string().optional(),
});

export const getCategories = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof getCategoriesSchema>) =>
		getCategoriesSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { pageIndex, pageSize, globalFilter, kind, parentId } = data;
		const offset = pageIndex * pageSize;

		const conditions = [];
		const trimmedFilter = globalFilter?.trim();
		if (trimmedFilter) {
			conditions.push(
				ilike(categories.name, `%${escapeLikePattern(trimmedFilter)}%`),
			);
		}
		if (kind === "main") {
			conditions.push(isNull(categories.parentId));
		} else if (kind === "subcategory") {
			conditions.push(isNotNull(categories.parentId));
		}
		if (parentId) {
			conditions.push(eq(categories.parentId, parentId));
		}

		const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

		const parentCategories = alias(categories, "parent_categories");

		const [categoryRows, [{ totalCount }], [countsRow]] = await Promise.all([
			db
				.select({
					id: categories.id,
					name: categories.name,
					iconUrl: categories.iconUrl,
					parentId: categories.parentId,
					parentName: parentCategories.name,
					subcategoryCount: sql<number>`(SELECT count(*)::int FROM "categories" AS child_cat WHERE child_cat."parent_id" = ${categories.id})`,
				})
				.from(categories)
				.leftJoin(
					parentCategories,
					eq(categories.parentId, parentCategories.id),
				)
				.where(whereClause)
				.orderBy(categories.name)
				.limit(pageSize)
				.offset(offset),
			db
				.select({ totalCount: count(categories.id) })
				.from(categories)
				.where(whereClause),
			db
				.select({
					mainCount: sql<number>`count(*) filter (where ${categories.parentId} is null)::int`,
					subcategoryCount: sql<number>`count(*) filter (where ${categories.parentId} is not null)::int`,
				})
				.from(categories),
		]);

		return {
			data: categoryRows,
			rowCount: totalCount,
			mainCount: Number(countsRow?.mainCount ?? 0),
			subcategoryCount: Number(countsRow?.subcategoryCount ?? 0),
		};
	});

async function assertValidMainCategoryParent(
	parentId: string,
	editingCategoryId?: string,
) {
	if (editingCategoryId && parentId === editingCategoryId) {
		throw new Error("A category cannot be its own Main Category.");
	}

	const [parentCategory] = await db
		.select({
			id: categories.id,
			parentId: categories.parentId,
		})
		.from(categories)
		.where(eq(categories.id, parentId))
		.limit(1);

	if (!parentCategory) {
		throw new Error("Selected Main Category was not found.");
	}

	if (parentCategory.parentId !== null) {
		throw new Error(
			"A Subcategory cannot be selected as a Main Category. Categories are limited to two levels.",
		);
	}
}

const addCategorySchema = z.object({
	name: z.string().min(1, "Name is required"),
	iconUrl: z.string().optional(),
	parentId: z.string().optional(),
});

export const addCategory = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof addCategorySchema>) =>
		addCategorySchema.parse(data),
	)
	.handler(async ({ data }) => {
		const parentId = data.parentId?.trim() || null;
		if (parentId) {
			await assertValidMainCategoryParent(parentId);
		}

		const [newCategory] = await db
			.insert(categories)
			.values({
				name: data.name,
				iconUrl: data.iconUrl || undefined,
				parentId: parentId || undefined,
			})
			.returning();

		invalidateCatalogCache();
		return newCategory;
	});

export const getCategory = createServerFn({
	method: "GET",
})
	.validator((data: { id: string }) => categoryIdSchema.parse(data))
	.handler(async ({ data }) => {
		const [category] = await db
			.select()
			.from(categories)
			.where(eq(categories.id, data.id))
			.limit(1);

		if (!category) {
			throw new Error("Category not found");
		}

		return category;
	});

const updateCategorySchema = z.object({
	id: z.string(),
	name: z.string().min(1, "Name is required"),
	iconUrl: z.string().optional(),
	parentId: z.string().optional().nullable(),
});

export const updateCategory = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof updateCategorySchema>) =>
		updateCategorySchema.parse(data),
	)
	.handler(async ({ data }) => {
		const normalizedParentId =
			data.parentId === undefined
				? undefined
				: data.parentId === null
					? null
					: data.parentId.trim() || null;

		if (normalizedParentId) {
			await assertValidMainCategoryParent(normalizedParentId, data.id);

			const [{ childCount }] = await db
				.select({ childCount: count(categories.id) })
				.from(categories)
				.where(eq(categories.parentId, data.id));

			if (childCount > 0) {
				throw new Error(
					"Cannot convert a Main Category with attached Subcategories into a Subcategory. Move or delete its Subcategories first.",
				);
			}
		}

		const [updatedCategory] = await db
			.update(categories)
			.set({
				name: data.name,
				iconUrl: data.iconUrl || undefined,
				parentId: normalizedParentId,
			})
			.where(eq(categories.id, data.id))
			.returning();

		invalidateCatalogCache();
		return updatedCategory;
	});

const categoryIdSchema = z.object({
	id: z.string().min(1),
});

const CATEGORY_BLOCKER_PRODUCT_PREVIEW_LIMIT = 50;

async function getCategoryDeletionDependencies(
	categoryId: string,
	includeProductPreview: boolean,
) {
	const [category] = await db
		.select({
			id: categories.id,
			name: categories.name,
			parentId: categories.parentId,
		})
		.from(categories)
		.where(eq(categories.id, categoryId))
		.limit(1);

	if (!category) {
		throw new Error("Category not found");
	}

	const subcategories = await db
		.select({
			id: categories.id,
			name: categories.name,
			iconUrl: categories.iconUrl,
			parentId: categories.parentId,
		})
		.from(categories)
		.where(eq(categories.parentId, categoryId))
		.orderBy(categories.name);

	const affectedCategoryIds = [categoryId, ...subcategories.map((s) => s.id)];

	const [[productCountRow], previewProducts] = await Promise.all([
		db
			.select({
				totalCount: sql<number>`count(distinct ${products.id})::int`,
			})
			.from(products)
			.innerJoin(
				productCategories,
				eq(products.id, productCategories.productId),
			)
			.where(inArray(productCategories.categoryId, affectedCategoryIds)),
		includeProductPreview
			? db
					.selectDistinct({
						id: products.id,
						name: products.name,
						brand: products.brand,
						status: products.status,
					})
					.from(products)
					.innerJoin(
						productCategories,
						eq(products.id, productCategories.productId),
					)
					.where(inArray(productCategories.categoryId, affectedCategoryIds))
					.orderBy(products.name, products.id)
					.limit(CATEGORY_BLOCKER_PRODUCT_PREVIEW_LIMIT)
			: Promise.resolve([]),
	]);

	return {
		category,
		subcategories,
		totalSubcategoryCount: subcategories.length,
		products: previewProducts,
		totalProductCount: Number(productCountRow?.totalCount ?? 0),
	};
}

export const getCategoryDeletionBlockers = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof categoryIdSchema>) =>
		categoryIdSchema.parse(data),
	)
	.handler(async ({ data }) => {
		return await getCategoryDeletionDependencies(data.id, true);
	});

const deleteCategorySchema = z.object({
	id: z.string().min(1),
});

export const deleteCategory = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof deleteCategorySchema>) =>
		deleteCategorySchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { subcategories, totalProductCount } =
			await getCategoryDeletionDependencies(data.id, false);

		if (subcategories.length > 0 || totalProductCount > 0) {
			const blockingParts: string[] = [];
			if (subcategories.length > 0) {
				blockingParts.push(
					`${subcategories.length} attached subcategor${subcategories.length === 1 ? "y" : "ies"}`,
				);
			}
			if (totalProductCount > 0) {
				blockingParts.push(
					`${totalProductCount} associated product${totalProductCount === 1 ? "" : "s"}`,
				);
			}
			throw new Error(
				`Cannot delete category because it has ${blockingParts.join(" and ")}. Reassign or remove them first.`,
			);
		}

		try {
			await db.delete(categories).where(eq(categories.id, data.id));
		} catch (error: unknown) {
			const pgCode =
				(error as { code?: string; cause?: { code?: string } })?.code ??
				(error as { cause?: { code?: string } })?.cause?.code;
			if (pgCode === "23503") {
				throw new Error(
					"Cannot delete category because it still has attached Subcategories or associated products.",
				);
			}
			throw error;
		}

		invalidateCatalogCache();
		return { success: true };
	});

const getActiveCategoriesSchema = z.object({
	q: searchTextSchema.optional(),
	storeId: z.string().optional(),
	score: z.enum(["gold", "silver", "bronze", "none"]).optional(),
	hideFlagged: z.boolean().optional(),
});

export const getActiveCategories = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof getActiveCategoriesSchema>) =>
		getActiveCategoriesSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const loadActiveCategories = async () => {
			const { q, storeId, score, hideFlagged } = data;
			const exclusionCondition = await getBrowseExclusionCondition(hideFlagged);

			const whereConditions = [eq(products.status, "approved")];

			if (score) {
				whereConditions.push(eq(products.score, score));
			}

			if (storeId) {
				whereConditions.push(
					sql`EXISTS (SELECT 1 FROM ${productStores} WHERE ${productStores.productId} = ${products.id} AND ${productStores.storeId} = ${storeId})`,
				);
			}

			const trimmedQ = q?.trim();
			if (trimmedQ) {
				whereConditions.push(buildProductTextSearchCondition(trimmedQ));
			}

			const whereClause = and(...whereConditions, exclusionCondition);

			// Evaluate whereClause once in matched_products and compute top-level counts,
			// subcategory counts, and total product count in a single round-trip.
			const result = await db.execute<{
				kind: "top" | "sub" | "total";
				id: string;
				cnt: number;
			}>(sql`
				WITH matched_products AS (
					SELECT ${products.id} AS id
					FROM ${products}
					WHERE ${whereClause}
				),
				matched_cats AS (
					SELECT
						mp.id AS product_id,
						${categories.id} AS category_id,
						${categories.parentId} AS parent_id
					FROM matched_products mp
					INNER JOIN ${productCategories} ON ${productCategories.productId} = mp.id
					INNER JOIN ${categories} ON ${categories.id} = ${productCategories.categoryId}
				)
				SELECT 'sub'::text AS kind, category_id AS id, count(distinct product_id)::int AS cnt
				FROM matched_cats
				WHERE parent_id IS NOT NULL
				GROUP BY category_id
				UNION ALL
				SELECT 'top'::text AS kind, coalesce(parent_id, category_id) AS id, count(distinct product_id)::int AS cnt
				FROM matched_cats
				GROUP BY coalesce(parent_id, category_id)
				UNION ALL
				SELECT 'total'::text AS kind, '__total__'::text AS id, count(*)::int AS cnt
				FROM matched_products
			`);

			const countsById = new Map<string, number>();
			let totalProductsCount = 0;

			for (const row of result.rows) {
				if (row.kind === "total") {
					totalProductsCount = Number(row.cnt ?? 0);
				} else if (row.kind === "sub") {
					countsById.set(row.id, Number(row.cnt));
				}
			}
			for (const row of result.rows) {
				if (row.kind === "top") {
					countsById.set(row.id, Number(row.cnt));
				}
			}

			return {
				categories: Array.from(countsById, ([id, count]) => ({ id, count })),
				totalProductsCount,
			};
		};

		const trimmedQ = data.q?.trim();
		if (data.hideFlagged || trimmedQ) {
			return loadActiveCategories();
		}
		const cacheKey = `activeCategories:${JSON.stringify({
			s: data.storeId ?? null,
			r: data.score ?? null,
		})}`;
		return publicCatalogCache.getOrSet(
			cacheKey,
			["catalog"],
			ACTIVE_CATEGORIES_CACHE_TTL_MS,
			loadActiveCategories,
		);
	});
