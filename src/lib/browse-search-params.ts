import { z } from "zod";
import {
	categoryIdSchema,
	categoryIdsSchema,
	searchTextSchema,
} from "./input-limits";

export const searchSchema = z.object({
	q: searchTextSchema.optional().catch(undefined),
	storeId: z.string().optional(),
	categoryId: z.string().optional(),
	subCategoryIds: categoryIdsSchema.optional().catch(undefined),
	score: z.enum(["gold", "silver", "bronze", "none"]).optional(),
});

export const storesSearchSchema = z.object({
	storeId: z.string().optional(),
	categoryId: z.string().optional(),
	subCategoryId: categoryIdSchema.optional().catch(undefined),
	q: searchTextSchema.optional().catch(undefined),
	score: z.enum(["gold", "silver", "bronze", "none"]).optional(),
});
