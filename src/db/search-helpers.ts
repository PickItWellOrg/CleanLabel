import { type SQL, sql } from "drizzle-orm";
import {
	categories,
	productCategories,
	productIngredients,
	products,
	userExcludedIngredients,
} from "./app-schema";

export function withoutExcludedIngredients(userId: string): SQL {
	return sql`NOT EXISTS (
		SELECT 1
		FROM ${productIngredients}
		INNER JOIN ${userExcludedIngredients}
			ON ${userExcludedIngredients.ingredientId} = ${productIngredients.ingredientId}
		WHERE ${productIngredients.productId} = ${products.id}
			AND ${userExcludedIngredients.userId} = ${userId}
	)`;
}

/**
 * Escapes PostgreSQL LIKE/ILIKE wildcard characters (`\`, `%`, `_`) so literal
 * characters in search queries (e.g. `"100%"`) match literally.
 */
export function escapeLikePattern(input: string): string {
	return input.replace(/[\\%_]/g, "\\$&");
}

/**
 * Builds an index-friendly diacritic-insensitive text search predicate over
 * products (`products_search_trgm_idx`) and their categories / Main Categories
 * (`categories_name_trgm_idx` + `categories_parent_id_idx` +
 * `product_categories_category_product_idx`) via `UNION`.
 *
 * Intentionally omits an explicit `ESCAPE` clause so PostgreSQL uses the
 * default `\` escape while keeping the `~~*` (`ILIKE`) operator strategy
 * required for `gin_trgm_ops` index matching.
 */
export function buildProductTextSearchCondition(trimmedQuery: string): SQL {
	const likePattern = `%${escapeLikePattern(trimmedQuery)}%`;

	return sql`${products.id} IN (
		SELECT p_search.id
		FROM ${products} AS p_search
		WHERE public.immutable_unaccent(
			p_search.name || ' ' || p_search.brand || ' ' || coalesce(p_search.raw_ingredients_text, '')
		) ILIKE public.immutable_unaccent(${likePattern})
		UNION
		SELECT pc_search.product_id
		FROM ${productCategories} AS pc_search
		INNER JOIN (
			SELECT c_match.id
			FROM ${categories} AS c_match
			WHERE public.immutable_unaccent(c_match.name) ILIKE public.immutable_unaccent(${likePattern})
			UNION
			SELECT c_child.id
			FROM ${categories} AS c_child
			INNER JOIN ${categories} AS c_parent ON c_child.parent_id = c_parent.id
			WHERE public.immutable_unaccent(c_parent.name) ILIKE public.immutable_unaccent(${likePattern})
		) AS matched_cats ON matched_cats.id = pc_search.category_id
	)`;
}
