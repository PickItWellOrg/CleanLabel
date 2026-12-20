import { createServerFn } from "@tanstack/react-start";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import {
	ingredients,
	products,
	userExcludedIngredients,
	userFavoriteProducts,
} from "#/db/app-schema";
import { account, user } from "#/db/auth-schema";
import { authMiddleware } from "./auth-functions";
import { approvedProduct } from "./product-visibility.server";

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

function listExclusions(database: Pick<typeof db, "select">, userId: string) {
	return database
		.select({ id: ingredients.id, name: ingredients.name })
		.from(userExcludedIngredients)
		.innerJoin(
			ingredients,
			eq(userExcludedIngredients.ingredientId, ingredients.id),
		)
		.where(eq(userExcludedIngredients.userId, userId));
}

export const getUserExcludedIngredients = createServerFn({
	method: "GET",
})
	.middleware([authMiddleware])
	.handler(async ({ context }) => listExclusions(db, context.session.user.id));

const setExcludedIngredientSchema = z.object({
	action: z.enum(["add", "remove"]),
	ingredientId: z.string().min(1),
});

export const setExcludedIngredient = createServerFn({
	method: "POST",
})
	.middleware([authMiddleware])
	.validator((data: z.infer<typeof setExcludedIngredientSchema>) =>
		setExcludedIngredientSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const userId = context.session.user.id;
		const forUser = eq(userExcludedIngredients.userId, userId);

		return db.transaction(async (tx) => {
			// Serialize edits for this account so concurrent removals cannot
			// both report that another exclusion remains.
			await tx
				.select({ id: user.id })
				.from(user)
				.where(eq(user.id, userId))
				.for("update");
			if (data.action === "remove") {
				await tx
					.delete(userExcludedIngredients)
					.where(
						and(
							forUser,
							eq(userExcludedIngredients.ingredientId, data.ingredientId),
						),
					);
			} else {
				await tx
					.insert(userExcludedIngredients)
					.values({ userId, ingredientId: data.ingredientId })
					.onConflictDoNothing();
			}
			return {
				status: data.action === "remove" ? "removed" : "added",
				exclusions: await listExclusions(tx, userId),
			} as const;
		});
	});

export const getUserFavoriteProducts = createServerFn({
	method: "GET",
})
	.middleware([authMiddleware])
	.handler(async ({ context }) => {
		const { session } = context;

		const fullProducts = await db.query.products.findMany({
			where: and(
				eq(products.status, "approved"),
				sql`EXISTS (
					SELECT 1
					FROM ${userFavoriteProducts} AS ufp
					WHERE ufp.product_id = ${products.id}
						AND ufp.user_id = ${session.user.id}
				)`,
			),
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

		const deleted = await db
			.delete(userFavoriteProducts)
			.where(
				and(
					eq(userFavoriteProducts.userId, session.user.id),
					eq(userFavoriteProducts.productId, data.productId),
				),
			)
			.returning({ productId: userFavoriteProducts.productId });

		if (deleted.length > 0) {
			return { status: "removed" };
		}

		const product = await db.query.products.findFirst({
			where: approvedProduct(data.productId),
			columns: { id: true },
		});

		if (!product) {
			throw new Error("Product not found");
		}

		await db
			.insert(userFavoriteProducts)
			.values({
				userId: session.user.id,
				productId: data.productId,
			})
			.onConflictDoNothing();

		return { status: "added" };
	});
