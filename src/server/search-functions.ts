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
import { categoryIdsSchema, searchTextSchema } from "#/lib/input-limits";
import {
	buildSearchPageCacheKey,
	publicCatalogCache,
} from "#/lib/server-cache.server";
import { getBrowseExclusionCondition } from "./browse-filter.server";

const CATALOG_SEARCH_CACHE_TTL_MS = 60_000;
const CATALOG_PAGE_CACHE_TTL_MS = 30_000;

const searchOptionsSchema = z.object({
	q: searchTextSchema.optional(),
	storeId: z.string().optional(),
	categoryId: z.string().optional(),
	subCategoryIds: categoryIdsSchema.optional(),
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
		columns: {
			id: true,
			name: true,
			brand: true,
			score: true,
			imageFrontUrl: true,
			imageFrontThumbhash: true,
		},
		with: {
			productStores: {
				columns: {},
				with: {
					store: {
						columns: {
							id: true,
							name: true,
							logoUrl: true,
						},
					},
				},
			},
			productIngredients: {
				columns: {
					ingredientId: true,
				},
			},
		},
	});

	const byId = new Map(fullProducts.map((p) => [p.id, p]));
	return productIds.flatMap((id) => {
		const p = byId.get(id);
		return p ? [p] : [];
	});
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

export const getPaginatedSearchResults = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof paginatedSearchSchema>) =>
		paginatedSearchSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const loadPage = async () => {
			const { limit, offset } = data;
			const whereClause = await buildProductSearchWhereClause(data);

			// Compute totalCount in the same scan via window function so trigram search
			// and filter predicates only execute once per request.
			const productRows = await db
				.select({
					id: products.id,
					totalCount: sql<number>`count(*) over()::int`,
				})
				.from(products)
				.where(whereClause)
				.orderBy(asc(products.createdAt), asc(products.id))
				.limit(limit)
				.offset(offset);

			let totalCount: number;
			if (productRows.length > 0) {
				totalCount = Number(productRows[0].totalCount ?? 0);
			} else if (offset === 0) {
				totalCount = 0;
			} else {
				const countRows = await db
					.select({ totalCount: count() })
					.from(products)
					.where(whereClause);
				totalCount = Number(countRows[0]?.totalCount ?? 0);
			}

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
		};

		const trimmedQ = data.q?.trim();
		if (data.hideFlagged || trimmedQ) {
			return loadPage();
		}
		const cacheKey = buildSearchPageCacheKey(data);
		return publicCatalogCache.getOrSet(
			cacheKey,
			["catalog"],
			CATALOG_PAGE_CACHE_TTL_MS,
			loadPage,
		);
	});

export const getSearchCategorySections = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof categorySectionsSchema>) =>
		categorySectionsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const loadSections = async () => {
			const { limitPerCategory } = data;
			const whereClause = await buildProductSearchWhereClause(data);

			const topCategoryIdExpr = sql<string>`coalesce(${categories.parentId}, ${categories.id}, ${UNCATEGORIZED_CATEGORY_ID})`;

			// Evaluate whereClause once in matched_products and reuse it for both
			// category grouping and totalProductsCount.
			const matchedProducts = db.$with("matched_products").as(
				db
					.select({
						id: products.id,
						createdAt: products.createdAt,
					})
					.from(products)
					.where(whereClause),
			);

			const baseMatches = db.$with("base_matches").as(
				db
					.selectDistinct({
						productId: matchedProducts.id,
						createdAt: matchedProducts.createdAt,
						topCategoryId: topCategoryIdExpr.as("top_category_id"),
					})
					.from(matchedProducts)
					.leftJoin(
						productCategories,
						eq(matchedProducts.id, productCategories.productId),
					)
					.leftJoin(
						categories,
						eq(productCategories.categoryId, categories.id),
					),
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

			const [sectionRows, topLevelCategories] = await Promise.all([
				db
					.with(matchedProducts, baseMatches, rankedMatches)
					.select({
						productId: rankedMatches.productId,
						topCategoryId: rankedMatches.topCategoryId,
						totalCount: rankedMatches.totalCount,
						totalProductsCount: sql<number>`(SELECT count(*)::int FROM ${matchedProducts})`,
					})
					.from(rankedMatches)
					.where(sql`${rankedMatches.rn} <= ${limitPerCategory}`)
					.orderBy(rankedMatches.topCategoryId, rankedMatches.rn),
				publicCatalogCache.getOrSet(
					"categories:topLevel",
					["catalog", "categories"],
					5 * 60_000,
					() =>
						db
							.select({
								id: categories.id,
								name: categories.name,
								iconUrl: categories.iconUrl,
							})
							.from(categories)
							.where(isNull(categories.parentId))
							.orderBy(asc(categories.name)),
				),
			]);

			if (sectionRows.length === 0) {
				return {
					sections: [],
					totalProductsCount: 0,
				};
			}

			const totalProductsCount = Number(
				sectionRows[0]?.totalProductsCount ?? 0,
			);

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
		};

		const trimmedQ = data.q?.trim();
		if (data.hideFlagged || trimmedQ) {
			return loadSections();
		}
		const cacheKey = `searchSections:${JSON.stringify({
			s: data.storeId ?? null,
			r: data.score ?? null,
			l: data.limitPerCategory,
		})}`;
		return publicCatalogCache.getOrSet(
			cacheKey,
			["catalog"],
			CATALOG_SEARCH_CACHE_TTL_MS,
			loadSections,
		);
	});
