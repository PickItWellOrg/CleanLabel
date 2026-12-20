import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "#/db";
import {
	categories,
	productCategories,
	productStores,
	products,
	stores,
} from "#/db/app-schema";
import { publicCatalogCache } from "#/lib/server-cache.server";

const HOME_CACHE_TTL_MS = 60_000;

const getHomeDataSchema = z
	.object({
		storeId: z.string().optional(),
	})
	.optional();

export const getHomeData = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof getHomeDataSchema>) =>
		getHomeDataSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const storeId = data?.storeId;
		return publicCatalogCache.getOrSet(
			`home:${storeId ?? "all"}`,
			["catalog"],
			HOME_CACHE_TTL_MS,
			async () => {
				const mainCategories = alias(categories, "main_categories");
				const productCountExpr = sql<number>`count(distinct ${products.id})::int`;

				const popularCategoryConditions = [
					eq(products.status, "approved"),
					isNull(mainCategories.parentId),
				];

				if (storeId) {
					popularCategoryConditions.push(
						sql`EXISTS (SELECT 1 FROM ${productStores} WHERE ${productStores.productId} = ${products.id} AND ${productStores.storeId} = ${storeId})`,
					);
				}

				const [allStores, fullProducts, popularCategories] = await Promise.all([
					db
						.select({
							id: stores.id,
							name: stores.name,
							logoUrl: stores.logoUrl,
							productCount: sql<number>`count(distinct ${products.id})::int`,
						})
						.from(stores)
						.leftJoin(productStores, eq(stores.id, productStores.storeId))
						.leftJoin(
							products,
							and(
								eq(productStores.productId, products.id),
								eq(products.status, "approved"),
							),
						)
						.groupBy(stores.id)
						.orderBy(stores.name),
					db.query.products.findMany({
						where: eq(products.status, "approved"),
						orderBy: [desc(products.createdAt), desc(products.id)],
						limit: 10,
						columns: {
							id: true,
							name: true,
							brand: true,
							score: true,
							imageFrontUrl: true,
							imageFrontThumbhash: true,
							status: true,
							createdAt: true,
						},
						with: {
							productCategories: {
								columns: {},
								with: {
									category: {
										columns: {
											name: true,
										},
									},
								},
							},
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
					}),
					db
						.select({
							id: mainCategories.id,
							name: mainCategories.name,
							iconUrl: mainCategories.iconUrl,
							productCount: productCountExpr,
						})
						.from(productCategories)
						.innerJoin(products, eq(productCategories.productId, products.id))
						.innerJoin(
							categories,
							eq(productCategories.categoryId, categories.id),
						)
						.innerJoin(
							mainCategories,
							sql`${mainCategories.id} = coalesce(${categories.parentId}, ${categories.id})`,
						)
						.where(and(...popularCategoryConditions))
						.groupBy(
							mainCategories.id,
							mainCategories.name,
							mainCategories.iconUrl,
						)
						.orderBy(desc(productCountExpr), asc(mainCategories.name))
						.limit(6),
				]);

				const recentProducts = fullProducts.map((p) => ({
					id: p.id,
					name: p.name,
					brand: p.brand,
					score: p.score,
					imageFrontUrl: p.imageFrontUrl,
					imageFrontThumbhash: p.imageFrontThumbhash,
					categoryName:
						p.productCategories?.[0]?.category?.name || "Uncategorized",
					storeName: p.productStores?.[0]?.store?.name || null,
					stores: p.productStores?.map((ps) => ps.store).filter(Boolean) || [],
					ingredientIds:
						p.productIngredients?.map((pi) => pi.ingredientId) || [],
					status: p.status,
					createdAt: p.createdAt,
				}));

				return {
					stores: allStores,
					recentProducts,
					popularCategories,
				};
			},
		);
	});
