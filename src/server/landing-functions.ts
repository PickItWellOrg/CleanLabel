import { createServerFn } from "@tanstack/react-start";
import { desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "#/db";
import { categories, products } from "#/db/app-schema";
import { publicCatalogCache } from "#/lib/server-cache.server";

export interface LandingRecentProduct {
	id: string;
	name: string;
	score: "gold" | "silver" | "bronze" | "none";
	imageFrontUrl: string | null;
	imageFrontThumbhash: string | null;
	storeNames: string[];
}

const LANDING_CACHE_TTL_MS = 60_000;

export const getLandingData = createServerFn({
	method: "GET",
}).handler(
	async (): Promise<{
		recentProducts: LandingRecentProduct[];
		mainCategoryCount: number;
	}> =>
		publicCatalogCache.getOrSet(
			"landing:v1",
			["catalog"],
			LANDING_CACHE_TTL_MS,
			async () => {
				const [fullProducts, mainCategoryRows] = await Promise.all([
					db.query.products.findMany({
						where: eq(products.status, "approved"),
						orderBy: [desc(products.createdAt), desc(products.id)],
						limit: 4,
						columns: {
							id: true,
							name: true,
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
											name: true,
										},
									},
								},
							},
						},
					}),
					db
						.select({
							count: sql<number>`count(*)::int`,
						})
						.from(categories)
						.where(isNull(categories.parentId)),
				]);

				const mainCategoryCount = mainCategoryRows[0]?.count ?? 0;

				const recentProducts: LandingRecentProduct[] = fullProducts.map(
					(product) => {
						const storeNames = Array.from(
							new Set(
								(product.productStores ?? [])
									.map((ps) => ps.store?.name?.trim())
									.filter((name): name is string => Boolean(name)),
							),
						);

						return {
							id: product.id,
							name: product.name,
							score: product.score,
							imageFrontUrl: product.imageFrontUrl,
							imageFrontThumbhash: product.imageFrontThumbhash,
							storeNames,
						};
					},
				);

				return {
					recentProducts,
					mainCategoryCount,
				};
			},
		),
);
