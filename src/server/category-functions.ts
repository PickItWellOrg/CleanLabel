import { createServerFn } from "@tanstack/react-start";
import {
	and,
	count,
	desc,
	eq,
	ilike,
	inArray,
	isNotNull,
	isNull,
	or,
	sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "#/db";
import {
	categories,
	offCategoryMappings,
	productCategories,
	productStores,
	products,
	unmappedOffTags,
} from "#/db/app-schema";
import { adminMiddleware } from "./auth-functions";

const getCategoriesSchema = z.object({
	pageIndex: z.number().default(0),
	pageSize: z.number().default(10),
	globalFilter: z.string().optional(),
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
			conditions.push(ilike(categories.name, `%${trimmedFilter}%`));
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

		return updatedCategory;
	});

export const getUnmappedTags = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof getCategoriesSchema>) =>
		getCategoriesSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { pageIndex, pageSize, globalFilter } = data;
		const offset = pageIndex * pageSize;

		const whereClause = globalFilter
			? ilike(unmappedOffTags.tag, `%${globalFilter}%`)
			: undefined;

		const [tagRows, [{ totalCount }]] = await Promise.all([
			db
				.select()
				.from(unmappedOffTags)
				.where(whereClause)
				.orderBy(desc(unmappedOffTags.occurrences))
				.limit(pageSize)
				.offset(offset),
			db
				.select({ totalCount: count(unmappedOffTags.tag) })
				.from(unmappedOffTags)
				.where(whereClause),
		]);

		return {
			data: tagRows,
			rowCount: totalCount,
		};
	});

const mapOffTagSchema = z.object({
	tag: z.string(),
	categoryId: z.string(),
});

export const mapOffTagToCategory = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof mapOffTagSchema>) =>
		mapOffTagSchema.parse(data),
	)
	.handler(async ({ data }) => {
		await db
			.insert(offCategoryMappings)
			.values({
				offTag: data.tag,
				categoryId: data.categoryId,
			})
			.onConflictDoUpdate({
				target: offCategoryMappings.offTag,
				set: { categoryId: data.categoryId },
			});

		await db.delete(unmappedOffTags).where(eq(unmappedOffTags.tag, data.tag));

		const productsToUpdate = await db
			.select({ id: products.id })
			.from(products)
			.where(sql`${products.offTags} @> ${JSON.stringify([data.tag])}::jsonb`);

		for (const p of productsToUpdate) {
			await db
				.update(productCategories)
				.set({ categoryId: data.categoryId })
				.where(eq(productCategories.productId, p.id));
		}

		return { success: true, updatedCount: productsToUpdate.length };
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

		return { success: true };
	});

const getActiveCategoriesSchema = z.object({
	q: z.string().optional(),
	storeId: z.string().optional(),
	score: z.enum(["gold", "silver", "bronze", "none"]).optional(),
});

export const getActiveCategories = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof getActiveCategoriesSchema>) =>
		getActiveCategoriesSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { q, storeId, score } = data;
		const activeParentCategories = alias(
			categories,
			"active_parent_categories",
		);
		const topCategoryIdExpr = sql<string>`coalesce(${activeParentCategories.id}, ${categories.id})`;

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
			const searchTerm = `%${trimmedQ}%`;
			const searchCondition = or(
				ilike(products.name, searchTerm),
				ilike(products.brand, searchTerm),
				ilike(categories.name, searchTerm),
				ilike(activeParentCategories.name, searchTerm),
				ilike(products.rawIngredientsText, searchTerm),
			);
			if (searchCondition) {
				whereConditions.push(searchCondition);
			}
		}

		const whereClause = and(...whereConditions);

		const [topLevelRows, subCategoryRows, totalCountRows] = await Promise.all([
			db
				.select({
					id: topCategoryIdExpr,
					count: sql<number>`count(distinct ${products.id})::int`,
				})
				.from(productCategories)
				.innerJoin(products, eq(productCategories.productId, products.id))
				.innerJoin(categories, eq(productCategories.categoryId, categories.id))
				.leftJoin(
					activeParentCategories,
					eq(categories.parentId, activeParentCategories.id),
				)
				.where(whereClause)
				.groupBy(topCategoryIdExpr),
			db
				.select({
					id: categories.id,
					count: sql<number>`count(distinct ${products.id})::int`,
				})
				.from(productCategories)
				.innerJoin(products, eq(productCategories.productId, products.id))
				.innerJoin(categories, eq(productCategories.categoryId, categories.id))
				.leftJoin(
					activeParentCategories,
					eq(categories.parentId, activeParentCategories.id),
				)
				.where(and(whereClause, isNotNull(categories.parentId)))
				.groupBy(categories.id),
			db
				.select({
					totalCount: sql<number>`count(distinct ${products.id})::int`,
				})
				.from(products)
				.leftJoin(
					productCategories,
					eq(products.id, productCategories.productId),
				)
				.leftJoin(categories, eq(productCategories.categoryId, categories.id))
				.leftJoin(
					activeParentCategories,
					eq(categories.parentId, activeParentCategories.id),
				)
				.where(whereClause),
		]);

		const countsById = new Map<string, number>();
		for (const row of subCategoryRows) {
			countsById.set(row.id, Number(row.count));
		}
		for (const row of topLevelRows) {
			countsById.set(row.id, Number(row.count));
		}

		return {
			categories: Array.from(countsById, ([id, count]) => ({ id, count })),
			totalProductsCount: Number(totalCountRows[0]?.totalCount ?? 0),
		};
	});
