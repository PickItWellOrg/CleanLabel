import { createServerFn } from "@tanstack/react-start";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import { productStores, products, stores } from "#/db/app-schema";
import {
	invalidateCatalogCache,
	publicCatalogCache,
} from "#/lib/server-cache.server";
import { adminMiddleware } from "./auth-functions";
import { getBrowseExclusionCondition } from "./browse-filter.server";

const STORES_CACHE_TTL_MS = 60_000;

const getStoresSchema = z
	.object({
		score: z.enum(["gold", "silver", "bronze", "none"]).optional(),
		hideFlagged: z.boolean().optional(),
	})
	.optional();

export const getStores = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof getStoresSchema>) =>
		getStoresSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const loadStores = async () => {
			const exclusionCondition = await getBrowseExclusionCondition(
				data?.hideFlagged,
			);
			const productJoinConditions = [
				eq(productStores.productId, products.id),
				eq(products.status, "approved"),
			];

			if (data?.score) {
				productJoinConditions.push(eq(products.score, data.score));
			}

			return await db
				.select({
					id: stores.id,
					name: stores.name,
					logoUrl: stores.logoUrl,
					productCount: sql<number>`count(distinct ${products.id})::int`,
				})
				.from(stores)
				.leftJoin(productStores, eq(stores.id, productStores.storeId))
				.leftJoin(products, and(...productJoinConditions, exclusionCondition))
				.groupBy(stores.id)
				.orderBy(stores.name);
		};

		if (data?.hideFlagged) {
			return loadStores();
		}
		return publicCatalogCache.getOrSet(
			`stores:${data?.score ?? "all"}`,
			["catalog"],
			STORES_CACHE_TTL_MS,
			loadStores,
		);
	});

const addStoreSchema = z.object({
	name: z.string().min(1, "Name is required"),
	logoUrl: z.string().optional(),
});

export const addStore = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof addStoreSchema>) =>
		addStoreSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const [newStore] = await db
			.insert(stores)
			.values({
				name: data.name,
				logoUrl: data.logoUrl || undefined,
			})
			.returning();

		invalidateCatalogCache();
		return newStore;
	});

const updateStoreSchema = z.object({
	id: z.string(),
	name: z.string().min(1, "Name is required"),
	logoUrl: z.string().optional(),
});

export const updateStore = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof updateStoreSchema>) =>
		updateStoreSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const [updatedStore] = await db
			.update(stores)
			.set({
				name: data.name,
				logoUrl: data.logoUrl || undefined,
			})
			.where(eq(stores.id, data.id))
			.returning();

		invalidateCatalogCache();
		return updatedStore;
	});

const storeIdSchema = z.object({
	id: z.string().min(1),
});

export const getStoreExclusiveProducts = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof storeIdSchema>) => storeIdSchema.parse(data))
	.handler(async ({ data }) => {
		const exclusiveProducts = await db
			.select({
				id: products.id,
				name: products.name,
				brand: products.brand,
			})
			.from(products)
			.innerJoin(productStores, eq(products.id, productStores.productId))
			.where(
				and(
					eq(productStores.storeId, data.id),
					sql`NOT EXISTS (
						SELECT 1 FROM ${productStores} ps2 
						WHERE ps2.product_id = ${products.id} 
						AND ps2.store_id != ${data.id}
					)`,
				),
			);

		return exclusiveProducts;
	});

const deleteStoreSchema = z.object({
	id: z.string().min(1),
});

export const deleteStore = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof deleteStoreSchema>) =>
		deleteStoreSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const exclusiveProducts = await db
			.select({
				id: products.id,
				name: products.name,
			})
			.from(products)
			.innerJoin(productStores, eq(products.id, productStores.productId))
			.where(
				and(
					eq(productStores.storeId, data.id),
					sql`NOT EXISTS (
						SELECT 1 FROM ${productStores} ps2 
						WHERE ps2.product_id = ${products.id} 
						AND ps2.store_id != ${data.id}
					)`,
				),
			);

		if (exclusiveProducts.length > 0) {
			throw new Error(
				`Cannot delete store because ${exclusiveProducts.length} product(s) are only available at this store. Please assign them to another store first.`,
			);
		}

		await db.delete(stores).where(eq(stores.id, data.id));

		invalidateCatalogCache();
		return { success: true };
	});
