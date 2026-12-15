# Launch feedback implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give clear recovery feedback, make Romanian names searchable and let users hide flagged products in Search and Stores.

**Architecture:** Keep browser preferences separate from the server’s authoritative ingredient matches. Use one SQL predicate across catalogue queries and one shared control backed by account-specific browser storage.

**Tech Stack:** TanStack Start, Router and Query, Drizzle, PostgreSQL, Better Auth, Paraglide, Node test runner via tsx.

**Spec:** [Approved launch design](../specs/2026-12-15-launch-feedback-design.md)

## Global constraints

- Use the approved EN and RO copy. Show Romanian search guidance only in English.
- Keep Home, Favorites, product details, warnings and store-name search unchanged.
- Start off, persist per browser and account, and make no allergy guarantees.
- Use isolated fixtures and mocked mail delivery. No production writes or live reset emails.

## Review focus

1. A rejected request must exit the submitting state and allow retry.
2. An ingredient after row 1,000 must be selectable.
3. Multiple matching ingredients must remove a product only once and leave zero-count stores available.
4. Switching accounts or reloading must never display another user’s results.
5. Empty results must let users restore flagged products without losing other filters.

## 1. Recovery feedback

**Files** — `src/routes/forgot-password.tsx`, `src/lib/request-reset.ts`, `messages/{en,ro}.json`, `tests/request-reset.test.ts`.

- [ ] Test `requestReset(email, redirectTo, send): Promise<boolean>` with a stub for `authClient.requestPasswordReset`. Assert both accepted addresses return true, returned errors and thrown failures return false, and a subsequent retry succeeds.
- [ ] Run `node --import tsx --test tests/request-reset.test.ts` and confirm the missing helper fails.
- [ ] Implement the helper, keep existing format validation, show a localized request error on failure and replace initial instructions with the approved confirmation on success. Preserve “Try another email”.
- [ ] Repeat the test, expect all green. Check both locales and retry with simulated requests. Record whether the reported no-response state reproduces.
- [ ] Commit the recovery change and tests.

## 2. Catalogue language and picker

**Files** — `src/server/ingredient-functions.ts`, `src/queries/ingredient-queries.ts`, `src/routes/_protected/app/{profile,search,stores}.tsx`, both message files and `tests/ingredient-picker.test.ts`.

- [ ] Seed 1,001 sorted names ending in “zahăr” in an isolated fixture. Assert the picker query returns the final ID and only id/name fields.
- [ ] Run `node --import tsx --test tests/ingredient-picker.test.ts` against the capped query and expect the last ID to be absent.
- [ ] Add `getIngredientChoices(): Promise<{id:string, name:string}[]>` and `ingredientChoicesQueryOptions()` for the Profile picker. Select ordered IDs and names without a page cap. Retain the existing exclusion of already selected IDs and admin pagination.
- [ ] Add English-only guidance at the picker, language setting and both product search fields. Replace “palm oil” with “ulei de palmier” and include “zahăr”.
- [ ] Rerun the test and verify the last item is selectable, disappears after selection and returns after removal. Check store search and Romanian text remain unchanged.
- [ ] Commit the picker and language changes.

## 3. Filter results and counts together

**Files** — `src/db/search-helpers.ts`, `src/server/{search,category,store}-functions.ts`, `src/queries/{search,product,store}-queries.ts`, `tests/browse-filter.test.ts`.

- [ ] Create two account fixtures and three approved products, one matching two exclusions, one matching one, one with no links. Assert filtered total 1, unfiltered total 3, distinct account results, correct category previews and offsets, and zero-count stores retained. Combine a text query with store, score and category filters.
- [ ] Run `node --import tsx --test tests/browse-filter.test.ts` and confirm filtered totals fail.
- [ ] Add optional `hideFlagged: boolean` to browsing requests. When true, require the session in the handler and pass its user ID to `withoutExcludedIngredients(userId: string): SQL`. Use a correlated NOT EXISTS over product ingredients and user exclusions. Apply it before grouping, ranking and pagination, and inside the store product join.
- [ ] Extend query factories with optional `browseUserId?: string` for active filtering. Include it in cache keys and send only the derived boolean. Keep ordinary callers unchanged.
- [ ] Rerun the fixture tests and verify unauthenticated filtered requests fail. Commit the server and query changes.

## 4. Shared browsing control

**Files** — `src/lib/browse-preference.ts`, `src/components/search/flagged-filter.tsx`, `src/components/app/user-product-preferences.tsx`, `src/queries/profile-queries.ts`, the three app routes and both message files from task 2, `tests/browse-preference.test.ts`.

- [ ] Assert default off, persistence through reload, isolation by account, graceful storage failure, and reset on clear or removal of the final exclusion. Loading exclusions must preserve the saved choice.
- [ ] Run `node --import tsx --test tests/browse-preference.test.ts` and confirm the missing module fails.
- [ ] Implement `readBrowsePreference(userId: string): boolean` and `setBrowsePreference(userId: string, enabled: boolean): void` with localStorage and an in-memory fallback. Scope exclusions by account. Refresh personal queries after Profile edits.
- [ ] Use the same preference in loaders and components. Defer personalized results until restoration, including expanded stores. Suppress stale placeholders across preference changes.
- [ ] Render the approved switch only with exclusions, count it, and wire both clear actions. Use EmptyProductsState’s actionLabel and onAction to disable just this filter when active.
- [ ] Run `node --import tsx --test tests/*.test.ts`, `npm run i18n:compile`, `npm exec --no -- tsc --noEmit`, Biome on changed files and `npm run build`. Expect zero failures.
- [ ] Check Search → Stores → reload, account changes, empty results preserving search text and score, and unaffected screens in both locales. Commit the shared control and tests.
