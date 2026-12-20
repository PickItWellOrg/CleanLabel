import { z } from "zod";

export const SEARCH_TEXT_MAX = 200;
export const PAGE_INDEX_MAX = 10_000;

export const searchTextSchema = z.string().max(SEARCH_TEXT_MAX);
export const pageIndexSchema = z
	.number()
	.int()
	.min(0)
	.max(PAGE_INDEX_MAX)
	.default(0);
export const pageSizeSchema = z.number().int().min(1).max(1000).default(10);
export const categoryIdSchema = z.string().max(100);
export const categoryIdsSchema = z.array(categoryIdSchema).max(100);
