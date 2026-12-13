import { createServerFn } from "@tanstack/react-start";
import { desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "#/db";
import { categories, products } from "#/db/app-schema";

export interface LandingRecentProduct {
	id: string;
	name: string;
	score: "gold" | "silver" | "bronze" | "none";
	imageFrontUrl: string | null;
	imageFrontThumbhash: string | null;
	storeNames: string[];
}

export const getLandingData = createServerFn({
	method: "GET",
}).handler(
	async (): Promise<{
		recentProducts: LandingRecentProduct[];
		mainCategoryCount: number;
	}> => {
		const [recentRows, mainCategoryRows] = await Promise.all([
			db
				.select({
					id: products.id,
					createdAt: products.createdAt,
				})
				.from(products)
				.where(eq(products.status, "approved"))
				.orderBy(desc(products.createdAt))
				.limit(4),
			db
				.select({
					count: sql<number>`count(*)::int`,
				})
				.from(categories)
				.where(isNull(categories.parentId)),
		]);

		const mainCategoryCount = mainCategoryRows[0]?.count ?? 0;

		if (recentRows.length === 0) {
			return {
				recentProducts: [],
				mainCategoryCount,
			};
		}

		const ids = recentRows.map((row) => row.id);
		const fullProducts = await db.query.products.findMany({
			where: inArray(products.id, ids),
			with: {
				productStores: {
					with: {
						store: true,
					},
				},
			},
		});

		const productById = new Map(
			fullProducts.map((product) => [product.id, product]),
		);
		const recentProducts: LandingRecentProduct[] = [];

		for (const row of recentRows) {
			const product = productById.get(row.id);
			if (!product) continue;

			const storeNames = Array.from(
				new Set(
					(product.productStores ?? [])
						.map((ps) => ps.store?.name?.trim())
						.filter((name): name is string => Boolean(name)),
				),
			);

			recentProducts.push({
				id: product.id,
				name: product.name,
				score: product.score,
				imageFrontUrl: product.imageFrontUrl,
				imageFrontThumbhash: product.imageFrontThumbhash,
				storeNames,
			});
		}

		return {
			recentProducts,
			mainCategoryCount,
		};
	},
);
