import { createServerFn } from "@tanstack/react-start";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import {
	categories,
	productCategories,
	productStores,
	products,
} from "#/db/app-schema";
import { buildProductTextSearchCondition } from "#/db/search-helpers";
import { getBrowseExclusionCondition } from "./browse-filter.server";

const searchOptionsSchema = z.object({
	q: z.string().optional(),
	storeId: z.string().optional(),
	categoryId: z.string().optional(),
	subCategoryIds: z.array(z.string()).optional(),
	score: z.enum(["gold", "silver", "bronze", "none"]).optional(),
	hideFlagged: z.boolean().optional(),
});

const paginatedSearchSchema = searchOptionsSchema.extend({
	limit: z.number().int().min(1).max(60).default(24),
	offset: z.number().int().min(0).default(0),
});

const categorySectionsSchema = searchOptionsSchema
	.omit({ categoryId: true, subCategoryIds: true })
	.extend({
		limitPerCategory: z.number().int().min(1).max(24).default(8),
	});

export const UNCATEGORIZED_CATEGORY_ID = "__uncategorized__";

async function buildProductSearchWhereClause(
	data: z.infer<typeof searchOptionsSchema>,
) {
	const { q, storeId, categoryId, subCategoryIds, score, hideFlagged } = data;
	const exclusionCondition = await getBrowseExclusionCondition(hideFlagged);
	const whereConditions = [eq(products.status, "approved")];

	if (score) {
		whereConditions.push(eq(products.score, score));
	}

	if (subCategoryIds && subCategoryIds.length > 0) {
		whereConditions.push(
			sql`EXISTS (
				SELECT 1
				FROM ${productCategories} AS pc_filter
				WHERE pc_filter.product_id = ${products.id}
					AND pc_filter.category_id IN (${sql.join(
						subCategoryIds.map((id) => sql`${id}`),
						sql`, `,
					)})
			)`,
		);
	} else if (categoryId === UNCATEGORIZED_CATEGORY_ID) {
		whereConditions.push(
			sql`NOT EXISTS (
				SELECT 1
				FROM ${productCategories} AS pc_filter
				WHERE pc_filter.product_id = ${products.id}
			)`,
		);
	} else if (categoryId) {
		whereConditions.push(
			sql`EXISTS (
				SELECT 1
				FROM ${productCategories} AS pc_filter
				WHERE pc_filter.product_id = ${products.id}
					AND pc_filter.category_id IN (
						SELECT c_filter.id
						FROM ${categories} AS c_filter
						WHERE c_filter.id = ${categoryId}
							OR c_filter.parent_id = ${categoryId}
					)
			)`,
		);
	}

	const trimmedQ = q?.trim();
	if (trimmedQ) {
		whereConditions.push(buildProductTextSearchCondition(trimmedQ));
	}

	if (storeId) {
		whereConditions.push(
			sql`EXISTS (
				SELECT 1
				FROM ${productStores} AS ps_filter
				WHERE ps_filter.product_id = ${products.id}
					AND ps_filter.store_id = ${storeId}
			)`,
		);
	}

	return and(...whereConditions, exclusionCondition);
}

async function hydrateProductsInOrder(productIds: string[]) {
	if (productIds.length === 0) return [];

	const fullProducts = await db.query.products.findMany({
		where: inArray(products.id, productIds),
		with: {
			productCategories: {
				with: { category: true },
			},
			productStores: {
				with: { store: true },
			},
			productIngredients: true,
		},
	});

	const byId = new Map(fullProducts.map((p) => [p.id, p]));
	return productIds.flatMap((id) => {
		const p = byId.get(id);
		return p ? [p] : [];
	});
}

function toSearchResultItem(
	p: Awaited<ReturnType<typeof hydrateProductsInOrder>>[number],
) {
	const stores = p.productStores?.map((ps) => ps.store).filter(Boolean) || [];
	return {
		product: {
			...p,
			ingredientIds: p.productIngredients?.map((pi) => pi.ingredientId) || [],
			stores,
		},
		category: p.productCategories?.[0]?.category || null,
		storeName: p.productStores?.[0]?.store?.name || null,
		stores,
	};
}

function toCompactSearchCardItem(
	p: Awaited<ReturnType<typeof hydrateProductsInOrder>>[number],
) {
	const stores = p.productStores?.map((ps) => ps.store).filter(Boolean) || [];
	return {
		product: {
			id: p.id,
			name: p.name,
			brand: p.brand,
			score: p.score,
			imageFrontUrl: p.imageFrontUrl,
			imageFrontThumbhash: p.imageFrontThumbhash,
			ingredientIds: p.productIngredients?.map((pi) => pi.ingredientId) || [],
			stores,
		},
		storeName: p.productStores?.[0]?.store?.name || null,
		stores,
	};
}

export const getSearchResults = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof searchOptionsSchema>) =>
		searchOptionsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const whereClause = await buildProductSearchWhereClause(data);

		const productRows = await db
			.select({
				id: products.id,
				createdAt: products.createdAt,
			})
			.from(products)
			.where(whereClause)
			.orderBy(asc(products.createdAt), asc(products.id));

		const sortedProducts = await hydrateProductsInOrder(
			productRows.map((pr) => pr.id),
		);

		return sortedProducts.map(toSearchResultItem);
	});

export const getPaginatedSearchResults = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof paginatedSearchSchema>) =>
		paginatedSearchSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { limit, offset } = data;
		const whereClause = await buildProductSearchWhereClause(data);

		const [productRows, countRows] = await Promise.all([
			db
				.select({
					id: products.id,
					createdAt: products.createdAt,
				})
				.from(products)
				.where(whereClause)
				.orderBy(asc(products.createdAt), asc(products.id))
				.limit(limit)
				.offset(offset),
			db.select({ totalCount: count() }).from(products).where(whereClause),
		]);

		const totalCount = Number(countRows[0]?.totalCount ?? 0);
		const hydrated = await hydrateProductsInOrder(
			productRows.map((row) => row.id),
		);
		const items = hydrated.map(toCompactSearchCardItem);
		const nextOffset =
			offset + items.length < totalCount ? offset + items.length : null;

		return {
			items,
			totalCount,
			nextOffset,
		};
	});

export const getSearchCategorySections = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof categorySectionsSchema>) =>
		categorySectionsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { limitPerCategory } = data;
		const whereClause = await buildProductSearchWhereClause(data);

		const topCategoryIdExpr = sql<string>`coalesce(${categories.parentId}, ${categories.id}, ${UNCATEGORIZED_CATEGORY_ID})`;

		const baseMatches = db.$with("base_matches").as(
			db
				.selectDistinct({
					productId: products.id,
					createdAt: products.createdAt,
					topCategoryId: topCategoryIdExpr.as("top_category_id"),
				})
				.from(products)
				.leftJoin(
					productCategories,
					eq(products.id, productCategories.productId),
				)
				.leftJoin(categories, eq(productCategories.categoryId, categories.id))
				.where(whereClause),
		);

		const rankedMatches = db.$with("ranked_matches").as(
			db
				.select({
					productId: baseMatches.productId,
					topCategoryId: baseMatches.topCategoryId,
					totalCount:
						sql<number>`count(*) over (partition by ${baseMatches.topCategoryId})::int`.as(
							"total_count",
						),
					rn: sql<number>`row_number() over (partition by ${baseMatches.topCategoryId} order by ${baseMatches.createdAt} asc, ${baseMatches.productId} asc)::int`.as(
						"rn",
					),
				})
				.from(baseMatches),
		);

		const [sectionRows, totalCountRows, topLevelCategories] = await Promise.all(
			[
				db
					.with(baseMatches, rankedMatches)
					.select({
						productId: rankedMatches.productId,
						topCategoryId: rankedMatches.topCategoryId,
						totalCount: rankedMatches.totalCount,
					})
					.from(rankedMatches)
					.where(sql`${rankedMatches.rn} <= ${limitPerCategory}`)
					.orderBy(rankedMatches.topCategoryId, rankedMatches.rn),
				db.select({ totalCount: count() }).from(products).where(whereClause),
				db
					.select()
					.from(categories)
					.where(isNull(categories.parentId))
					.orderBy(asc(categories.name)),
			],
		);

		const totalProductsCount = Number(totalCountRows[0]?.totalCount ?? 0);
		if (sectionRows.length === 0) {
			return {
				sections: [],
				totalProductsCount,
			};
		}

		const uniqueProductIds = Array.from(
			new Set(sectionRows.map((row) => row.productId)),
		);
		const hydratedProducts = await hydrateProductsInOrder(uniqueProductIds);
		const compactProductById = new Map(
			hydratedProducts.map((p) => [p.id, toCompactSearchCardItem(p)]),
		);

		const groupedRows = new Map<
			string,
			{
				totalCount: number;
				products: ReturnType<typeof toCompactSearchCardItem>[];
			}
		>();

		for (const row of sectionRows) {
			const item = compactProductById.get(row.productId);
			if (!item) continue;

			const existing = groupedRows.get(row.topCategoryId);
			if (existing) {
				existing.products.push(item);
			} else {
				groupedRows.set(row.topCategoryId, {
					totalCount: Number(row.totalCount),
					products: [item],
				});
			}
		}

		const sections = topLevelCategories.flatMap((cat) => {
			const group = groupedRows.get(cat.id);
			if (!group || group.products.length === 0) return [];
			return [
				{
					category: {
						id: cat.id,
						name: cat.name,
						iconUrl: cat.iconUrl,
					},
					totalCount: group.totalCount,
					products: group.products,
				},
			];
		});

		const uncategorizedGroup = groupedRows.get(UNCATEGORIZED_CATEGORY_ID);
		if (uncategorizedGroup && uncategorizedGroup.products.length > 0) {
			sections.push({
				category: {
					id: UNCATEGORIZED_CATEGORY_ID,
					name: "Other",
					iconUrl: null,
				},
				totalCount: uncategorizedGroup.totalCount,
				products: uncategorizedGroup.products,
			});
		}

		return {
			sections,
			totalProductsCount,
		};
	});
