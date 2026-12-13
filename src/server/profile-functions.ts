import { createServerFn } from "@tanstack/react-start";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import {
	ingredients,
	products,
	userExcludedIngredients,
	userFavoriteProducts,
} from "#/db/app-schema";
import { account } from "#/db/auth-schema";
import { authMiddleware } from "./auth-functions";

export const getUserAccountInfo = createServerFn({
	method: "GET",
})
	.middleware([authMiddleware])
	.handler(async ({ context }) => {
		const accounts = await db
			.select({
				providerId: account.providerId,
				password: account.password,
			})
			.from(account)
			.where(eq(account.userId, context.session.user.id));

		return {
			hasPassword: accounts.some(
				(acc) => acc.providerId === "credential" && Boolean(acc.password),
			),
			providers: accounts.map((acc) => acc.providerId),
		};
	});

export const getUserExcludedIngredients = createServerFn({
	method: "GET",
})
	.middleware([authMiddleware])
	.handler(async ({ context }) => {
		const { session } = context;

		const excluded = await db
			.select({
				id: ingredients.id,
				name: ingredients.name,
			})
			.from(userExcludedIngredients)
			.innerJoin(
				ingredients,
				eq(userExcludedIngredients.ingredientId, ingredients.id),
			)
			.where(eq(userExcludedIngredients.userId, session.user.id));

		return excluded;
	});

const toggleExcludedIngredientSchema = z.object({
	ingredientId: z.string().min(1),
});

export const toggleExcludedIngredient = createServerFn({
	method: "POST",
})
	.middleware([authMiddleware])
	.validator((data: z.infer<typeof toggleExcludedIngredientSchema>) =>
		toggleExcludedIngredientSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		const existing = await db.query.userExcludedIngredients.findFirst({
			where: and(
				eq(userExcludedIngredients.userId, session.user.id),
				eq(userExcludedIngredients.ingredientId, data.ingredientId),
			),
		});

		if (existing) {
			await db
				.delete(userExcludedIngredients)
				.where(
					and(
						eq(userExcludedIngredients.userId, session.user.id),
						eq(userExcludedIngredients.ingredientId, data.ingredientId),
					),
				);
			return { status: "removed" };
		} else {
			await db.insert(userExcludedIngredients).values({
				userId: session.user.id,
				ingredientId: data.ingredientId,
			});
			return { status: "added" };
		}
	});

export const getUserFavoriteProducts = createServerFn({
	method: "GET",
})
	.middleware([authMiddleware])
	.handler(async ({ context }) => {
		const { session } = context;

		const favRows = await db
			.select({
				productId: userFavoriteProducts.productId,
			})
			.from(userFavoriteProducts)
			.where(eq(userFavoriteProducts.userId, session.user.id));

		if (favRows.length === 0) return [];

		const fullProducts = await db.query.products.findMany({
			where: inArray(
				products.id,
				favRows.map((r) => r.productId),
			),
			with: {
				productStores: {
					with: { store: true },
				},
				productIngredients: true,
			},
		});

		return fullProducts.map((p) => ({
			id: p.id,
			name: p.name,
			brand: p.brand,
			score: p.score,
			imageFrontUrl: p.imageFrontUrl,
			imageFrontThumbhash: p.imageFrontThumbhash,
			storeName: p.productStores?.[0]?.store?.name || null,
			stores: p.productStores?.map((ps) => ps.store).filter(Boolean) || [],
			ingredientIds: p.productIngredients?.map((pi) => pi.ingredientId) || [],
		}));
	});

const toggleFavoriteProductSchema = z.object({
	productId: z.string().min(1),
});

export const toggleFavoriteProduct = createServerFn({
	method: "POST",
})
	.middleware([authMiddleware])
	.validator((data: z.infer<typeof toggleFavoriteProductSchema>) =>
		toggleFavoriteProductSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		const existing = await db.query.userFavoriteProducts.findFirst({
			where: and(
				eq(userFavoriteProducts.userId, session.user.id),
				eq(userFavoriteProducts.productId, data.productId),
			),
		});

		if (existing) {
			await db
				.delete(userFavoriteProducts)
				.where(
					and(
						eq(userFavoriteProducts.userId, session.user.id),
						eq(userFavoriteProducts.productId, data.productId),
					),
				);
			return { status: "removed" };
		} else {
			await db.insert(userFavoriteProducts).values({
				userId: session.user.id,
				productId: data.productId,
			});
			return { status: "added" };
		}
	});
