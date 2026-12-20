import { createServerFn } from "@tanstack/react-start";
import { count, eq, ilike } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import { ingredients } from "#/db/app-schema";
import { escapeLikePattern } from "#/db/search-helpers";
import {
	pageIndexSchema,
	pageSizeSchema,
	searchTextSchema,
} from "#/lib/input-limits";
import {
	invalidateCacheTags,
	invalidateCatalogCache,
	publicCatalogCache,
} from "#/lib/server-cache.server";
import { adminMiddleware } from "./auth-functions";

const INGREDIENT_CHOICES_CACHE_TTL_MS = 5 * 60_000;

const getIngredientsSchema = z.object({
	pageIndex: pageIndexSchema,
	pageSize: pageSizeSchema,
	globalFilter: searchTextSchema.optional(),
});

export const getIngredients = createServerFn({
	method: "GET",
})
	.validator((data: z.input<typeof getIngredientsSchema>) =>
		getIngredientsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { pageIndex, pageSize, globalFilter } = data;
		const offset = pageIndex * pageSize;

		const whereClause = globalFilter
			? ilike(ingredients.name, `%${escapeLikePattern(globalFilter)}%`)
			: undefined;

		const [ingredientRows, [{ totalCount }]] = await Promise.all([
			db
				.select()
				.from(ingredients)
				.where(whereClause)
				.orderBy(ingredients.name)
				.limit(pageSize)
				.offset(offset),
			db
				.select({ totalCount: count(ingredients.id) })
				.from(ingredients)
				.where(whereClause),
		]);

		return {
			data: ingredientRows,
			rowCount: totalCount,
		};
	});

export const getIngredientChoices = createServerFn({ method: "GET" }).handler(
	async () =>
		publicCatalogCache.getOrSet(
			"ingredients:choices",
			["ingredients"],
			INGREDIENT_CHOICES_CACHE_TTL_MS,
			() =>
				db
					.select({ id: ingredients.id, name: ingredients.name })
					.from(ingredients)
					.orderBy(ingredients.name),
		),
);

const addIngredientSchema = z.object({
	name: z.string().min(1, "Name is required"),
	description: z.string().optional(),
});

export const addIngredient = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof addIngredientSchema>) =>
		addIngredientSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const [newIngredient] = await db
			.insert(ingredients)
			.values({
				name: data.name,
				description: data.description || undefined,
			})
			.returning();

		invalidateCacheTags("ingredients");
		return newIngredient;
	});

const ingredientIdSchema = z.object({
	id: z.string().min(1),
});

export const getIngredient = createServerFn({
	method: "GET",
})
	.validator((data: { id: string }) => ingredientIdSchema.parse(data))
	.handler(async ({ data }) => {
		const [ingredient] = await db
			.select()
			.from(ingredients)
			.where(eq(ingredients.id, data.id))
			.limit(1);

		if (!ingredient) {
			throw new Error("Ingredient not found");
		}

		return ingredient;
	});

const updateIngredientSchema = z.object({
	id: z.string(),
	name: z.string().min(1, "Name is required"),
	description: z.string().optional(),
});

export const updateIngredient = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof updateIngredientSchema>) =>
		updateIngredientSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const [updatedIngredient] = await db
			.update(ingredients)
			.set({
				name: data.name,
				description: data.description || undefined,
			})
			.where(eq(ingredients.id, data.id))
			.returning();

		invalidateCacheTags("ingredients");
		invalidateCatalogCache();
		return updatedIngredient;
	});

const deleteIngredientSchema = z.object({
	id: z.string().min(1),
});

export const deleteIngredient = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof deleteIngredientSchema>) =>
		deleteIngredientSchema.parse(data),
	)
	.handler(async ({ data }) => {
		await db.delete(ingredients).where(eq(ingredients.id, data.id));

		invalidateCacheTags("ingredients");
		invalidateCatalogCache();
		return { success: true };
	});
