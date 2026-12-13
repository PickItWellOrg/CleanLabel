# 0008. PostgreSQL Trigram & Immutable Unaccent Catalog Search

Status: accepted

## Context

PickItWell's consumer catalog search must match across Catalog Data in both Romanian and English — specifically product names, brands, raw ingredient label text (including Additive E-codes such as `E330` or `E250`), Main Categories, and Subcategories — as the catalog scales from hundreds to 1,000–25,000 products.

The previous implementation ran unindexed `ILIKE '%query%'` predicates joined across `products`, `product_categories`, `categories`, a self-joined parent `categories` alias, and `product_stores` in a single `OR` clause. This forced sequential scans across every table, could not fold Romanian diacritics (`"bauturi"` failed to match `"Băuturi"`), and multiplied rows before deduplication with `SELECT DISTINCT` / `COUNT(DISTINCT)`.

## Decision

1. **In-Postgres `pg_trgm` + `immutable_unaccent` expression GIN indexes**:
   - Enable `pg_trgm`, `unaccent`, and `pg_stat_statements` in PostgreSQL (`drizzle/0016_enable_search_extensions.sql`).
   - Define `public.immutable_unaccent(text)` wrapping `public.unaccent('public.unaccent', $1)` as an `IMMUTABLE PARALLEL SAFE STRICT` SQL function so PostgreSQL permits GIN trigram expression indexes over diacritic-folded text.
   - Index both `products` (`products_search_trgm_idx` on `public.immutable_unaccent(name || ' ' || brand || ' ' || coalesce(raw_ingredients_text, '')) gin_trgm_ops`) and `categories` (`categories_name_trgm_idx` on `public.immutable_unaccent(name) gin_trgm_ops`), paired with B-tree and reverse junction indexes (`categories_parent_id_idx`, `product_categories_category_product_idx`, `product_stores_store_product_idx`).

2. **`UNION` semi-join query structure (`src/db/search-helpers.ts`)**:
   - Rewrite cross-table `OR` search into `products.id IN (<product trigram match> UNION <category/Main Category trigram match -> product_categories>)`.
   - Express category, Subcategory, and store filters via `EXISTS` / `NOT EXISTS` semi-joins instead of row-multiplying `LEFT JOIN`s, allowing `products` queries to paginate and count cleanly without `SELECT DISTINCT`.
   - Escape LIKE wildcards (`\`, `%`, `_`) without an explicit `ESCAPE` clause so PostgreSQL keeps the `~~*` operator strategy required for `gin_trgm_ops`.

## Considered Options

- **PostgreSQL `tsvector` full-text search**: Rejected because word-stemming tokenizers do not support arbitrary infix substring matching needed for partial Romanian words and E-code fragments (e.g., searching `"330"` or `"sorb"` inside `"sorbat de potasiu"`), and Romanian dictionary/stemming support is less predictable than trigram matching for short grocery labels.
- **External search engine (Meilisearch / Algolia)**: Rejected to avoid extra hosting infrastructure, index synchronization pipelines, and eventual-consistency lag between admin catalog edits and consumer search results at PickItWell's medium catalog scale.

## Consequences

- Writes to `products` and `categories` pay small GIN index maintenance overhead, and future migrations must preserve `public.immutable_unaccent(text)` before creating or modifying the expression indexes.
- Every consumer catalog search query must call `buildProductTextSearchCondition` (matching the exact index expression) so both search results and active category counts remain identical and index-backed.
- Revisit this decision if catalog size grows well beyond ~25,000–50,000 products or if PickItWell requires relevance ranking with typo-correction, synonym expansion, or multi-language morphological stemming.
