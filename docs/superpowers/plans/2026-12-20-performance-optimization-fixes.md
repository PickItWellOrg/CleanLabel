# Performance optimization follow-up fixes implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the two regressions identified during the performance optimization audit (blocking SSR layout queries on `/app/*` and incomplete server cache invalidation on ingredient edits/deletes) and apply the four optional polish cleanups without regressing bundle size, query speed, or test coverage.

**Architecture:** Keep blocking route loaders strictly scoped to above-the-fold primary page data while starting shared user preferences and below-the-fold queries non-blocking so `@tanstack/router-ssr-query-core` streams them without delaying TTFB. Keep `publicCatalogCache` invalidation consistent with all catalog payloads that embed ingredient data, and retain lazy-loaded dialog chunks while preserving Radix Dialog exit transitions.

**Tech Stack:** TanStack Start, TanStack Router, TanStack Query v5 (`queryClient.query`), Drizzle ORM, PostgreSQL / PGlite, React 19 (`lazy`/`Suspense`), Radix UI, Biome, Node test runner via `tsx`.

## Global constraints

- Preserve all measured bundle wins from the uncommitted optimization pass (`index-*.js`, `_productId-*.js`, `/app/*` lazy `Onboarding`, lazy dialogs, and `0` leaked server chunks in `.output/public/assets`).
- Do not reintroduce `TooltipProvider` to `src/routes/__root.tsx`.
- Do not change public API shapes, database schemas, or client-facing copy.
- Keep `server-cache.server.ts` test-runtime auto-bypass intact and add focused unit tests for any new cache behavior.

## Review focus

1. Cold/SSR loads of `/app`, `/app/products/$productId`, `/app/search`, and `/app/stores` must not await `userExcludedIngredients` or `userFavoriteProducts` before rendering HTML, while `/app/favorites` and `/app/profile` still await their primary data.
2. Updating or deleting an ingredient must immediately invalidate cached catalog entries (`product:details:*`, `home:*`, `searchPage:*`, `searchSections:*`) in addition to `"ingredients"`, while adding a new unlinked ingredient only invalidates `"ingredients"`.
3. Navigating to a nonexistent or unapproved `/app/products/$productId` must not fire `getProductAlternatives` or `getMyOpenProductErrorReport`, and no route should call deprecated `queryClient.prefetchQuery`.
4. All four lazy-loaded dialogs (`LandingInfoDialog`, `PwaInstallDialog`, `ProductImageLightbox`, `ProductReportErrorDialog`) must still defer chunk loading until first open, and must play their Radix close transition instead of unmounting immediately on close.
5. `subCategoryIds` order must not fragment `searchPage` cache keys, and `ProductForm` must still render working tooltips inside `/admin/add-product` via `SidebarProvider`'s `TooltipProvider`.

## 1. Make `/app` layout user-preference prefetching non-blocking

**Files** — `src/routes/_protected/app/route.tsx`, `src/routes/_protected/app/favorites.tsx`, `src/routes/_protected/app/profile.tsx`.

- [ ] Inspect `src/routes/_protected/app/route.tsx` lines 27–39. Replace the blocking `await Promise.all([...])` in `loader` with non-blocking `void queryClient.query({ ...userExcludedIngredientsQueryOptions(session.user.id), staleTime: "static" }).catch(() => {});` and `void queryClient.query({ ...userFavoriteProductsQueryOptions(), staleTime: "static" }).catch(() => {});`.
- [ ] Verify `src/routes/_protected/app/favorites.tsx` keeps its blocking `await queryClient.query({ ...userFavoriteProductsQueryOptions(), staleTime: "static" })` loader and `src/routes/_protected/app/profile.tsx` keeps its blocking `await Promise.all([...])` loader (since favorites and exclusions are primary above-the-fold content on those two routes).
- [ ] Confirm `UserProductPreferencesProvider` in `src/components/app/user-product-preferences.tsx` still behaves cleanly when those queries resolve asynchronously (it already uses `useQuery`, not `useSuspenseQuery`).
- [ ] Run `npx tsc --noEmit` and verify zero type errors.

## 2. Invalidate catalog cache on ingredient updates and deletes

**Files** — `src/server/ingredient-functions.ts`, `tests/server-cache.test.ts`.

- [ ] Add a unit test in `tests/server-cache.test.ts` verifying that invalidating `"catalog"` + `"ingredients"` drops `product:details:*`, `home:*`, `searchPage:*`, and `ingredients:choices` entries together, while invalidating only `"ingredients"` leaves `"catalog"` entries intact.
- [ ] Run `npx tsx --test tests/server-cache.test.ts` and confirm the test passes against `createServerCache`.
- [ ] In `src/server/ingredient-functions.ts`, import `invalidateCatalogCache` from `#/lib/server-cache.server`.
- [ ] Call `invalidateCatalogCache()` alongside `invalidateCacheTags("ingredients")` in `updateIngredient` and `deleteIngredient`. Keep `addIngredient` calling only `invalidateCacheTags("ingredients")`.
- [ ] Run `npx tsx --test tests/server-cache.test.ts` and confirm all cache tests pass.

## 3. Gate `$productId` secondary prefetches after product lookup and drop deprecated `prefetchQuery`

**Files** — `src/routes/_protected/app/products/$productId.tsx`.

- [ ] In the `loader` of `src/routes/_protected/app/products/$productId.tsx` (lines 80–97), await `queryClient.query({ ...productDetailsQueryOptions(productId), staleTime: "static" })` and check `if (!product) { throw notFound(); }` *before* starting secondary prefetches.
- [ ] After confirming `product` exists, start below-the-fold alternatives and open error report status non-blocking using `queryClient.query(...)` instead of deprecated `queryClient.prefetchQuery(...)`:
  - `void queryClient.query({ ...productAlternativesQueryOptions(productId), staleTime: "static" }).catch(() => {});`
  - `void queryClient.query({ ...myOpenProductErrorReportQueryOptions(productId), staleTime: "static" }).catch(() => {});`
- [ ] Confirm `ProductDetails` still reads `alternatives` and `openReportStatus` via `useQuery` without blocking navigation or SSR rendering.
- [ ] Search `src/` for any remaining `prefetchQuery` calls to confirm none remain in the uncommitted diff.

## 4. Preserve Radix Dialog close animations on lazy-loaded dialogs

**Files** — `src/routes/index.tsx`, `src/components/landing/landing-legal-layout.tsx`, `src/lib/pwa-install.tsx`, `src/routes/_protected/app/products/$productId.tsx`.

- [ ] In `src/routes/index.tsx`, add a sticky `hasOpenedModal` state (`useState(false)`), set it to `true` when a modal topic is selected (or via `if (modalTopic !== null && !hasOpenedModal) setHasOpenedModal(true)`), and gate `<Suspense fallback={null}><LandingInfoDialog ... /></Suspense>` on `hasOpenedModal` instead of `modalTopic !== null`.
- [ ] In `src/components/landing/landing-legal-layout.tsx`, apply the same sticky `hasOpenedModal` pattern (`useState(modalTopic !== null)` plus render-time promotion when `modalTopic !== null && !hasOpenedModal`) so controlled prop updates (including deep links) mount the lazy dialog once and keep it mounted through its close transition.
- [ ] In `src/lib/pwa-install.tsx`, track sticky `hasOpenedGuide` state (`useState(false)`), promote when `guideOpen` becomes `true`, and gate `<Suspense fallback={null}><PwaInstallDialog ... /></Suspense>` on `hasOpenedGuide` instead of `guideOpen`.
- [ ] In `src/routes/_protected/app/products/$productId.tsx`, track sticky `hasOpenedLightbox` and `hasOpenedReportDialog` flags and gate the two lazy dialog `<Suspense>` blocks on those flags instead of `isLightboxOpen` / `isReportDialogOpen`.
- [ ] Verify that none of the four lazy chunks are requested on initial page load (only after first open—or hover/focus preload for `ProductImageLightbox`) and that closing each dialog animates smoothly.

## 5. Cache key normalization, redundant `TooltipProvider` cleanup, and topology note

**Files** — `src/server/search-functions.ts`, `src/components/ProductForm.tsx`, `src/lib/server-cache.server.ts`, `tests/search-pagination.test.ts` (or `tests/server-cache.test.ts`).

- [ ] In `src/server/search-functions.ts` (`getPaginatedSearchResults`), normalize `subCategoryIds` in the `searchPage` cache key using `data.subCategoryIds?.length ? [...data.subCategoryIds].sort() : null` so equivalent subcategory arrays in different orders hit the same cache entry.
- [ ] In `src/components/ProductForm.tsx`, remove the redundant `<TooltipProvider>` wrapper added around `PhotoUploadCard`'s remove-photo `<Tooltip>` and its `TooltipProvider` import, since `ProductForm` is rendered inside `/_protected/admin` where `SidebarProvider` already provides `<TooltipProvider delayDuration={0}>` (bringing `ProductForm.tsx` cleanly back to `HEAD`).
- [ ] In `src/lib/server-cache.server.ts`, add a brief JSDoc comment above `publicCatalogCache` documenting that it assumes a single long-lived Node.js instance (Railway Hobby per ADR 0009) and noting that horizontal scaling would allow up to 30–60s cross-replica staleness after admin writes unless backed by shared storage.

## 6. Final verification

- [ ] Run the full test suite: `npx tsx --test tests/*.test.ts` — expect all tests passing.
- [ ] Run TypeScript check: `npx tsc --noEmit` — expect 0 errors.
- [ ] Run Biome on all modified files: `npx biome check` on touched files — expect 0 errors.
- [ ] Run production build: `npm run build` — verify clean build, verify bundle sizes did not regress, and confirm 0 server chunks leaked into `.output/public/assets`.
- [ ] Review `git status` and `git diff --stat` to confirm `src/components/ProductForm.tsx` is clean and all fixes are minimal and well-scoped.
