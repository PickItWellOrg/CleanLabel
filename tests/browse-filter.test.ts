import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import {
	createPostgresFixture,
	createPostgresRequest,
} from "./fixtures/postgres";

test("the browsing filter uses saved exclusions", async (t) => {
	const client = await createPostgresFixture(t);
	await client.exec(`
		INSERT INTO "user" (id, name, email) VALUES
			('account-a', 'Account A', 'a@example.test'),
			('account-b', 'Account B', 'b@example.test');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('a', 'session-a', 'account-a', now(), now() + interval '1 day'),
			('b', 'session-b', 'account-b', now(), now() + interval '1 day');
		INSERT INTO ingredients (id, name) VALUES
			('sugar', 'zahăr'),
			('palm', 'ulei de palmier');
		INSERT INTO user_excluded_ingredients (user_id, ingredient_id) VALUES
			('account-a', 'sugar'),
			('account-a', 'palm'),
			('account-b', 'sugar');
		INSERT INTO products (id, name, brand, score, status, created_at) VALUES
			('both', 'Brânză afumată', 'Fixture', 'silver', 'approved', '2020-01-01'),
			('one', 'Brânză sărată', 'Fixture', 'gold', 'approved', '2020-01-02'),
			('unlinked', 'Brânză proaspătă', 'Fixture', 'gold', 'approved', '2020-01-03');
		INSERT INTO product_ingredients (product_id, ingredient_id) VALUES
			('both', 'sugar'),
			('both', 'palm'),
			('one', 'palm');
		INSERT INTO categories (id, name, parent_id) VALUES
			('dairy', 'Lactate', null),
			('fresh', 'Brânzeturi proaspete', 'dairy'),
			('aged', 'Brânzeturi maturate', 'dairy');
		INSERT INTO product_categories (product_id, category_id) VALUES
			('both', 'fresh'),
			('both', 'aged'),
			('one', 'aged'),
			('unlinked', 'fresh');
		INSERT INTO stores (id, name) VALUES
			('alpha', 'Alpha'),
			('beta', 'Beta');
		INSERT INTO product_stores (product_id, store_id) VALUES
			('both', 'alpha'),
			('one', 'beta'),
			('unlinked', 'beta');
	`);

	const {
		getPaginatedSearchResults,
		getSearchCategorySections,
		getSearchResults,
	} = await import("../src/server/search-functions");
	const { getActiveCategories } = await import(
		"../src/server/category-functions"
	);
	const { getStores } = await import("../src/server/store-functions");
	const accountA = createPostgresRequest("session-a");
	const accountB = createPostgresRequest("session-b");

	await t.test(
		"totals and offsets count products once after exclusions",
		async () => {
			const filtered = { hideFlagged: true, limit: 1 };
			const publicPage = await getPaginatedSearchResults({
				data: { limit: 1 },
			});
			const firstPageA = await accountA.run(() =>
				getPaginatedSearchResults({ data: filtered }),
			);
			assert.equal(publicPage.totalCount, 3);
			assert.equal(publicPage.nextOffset, 1);
			assert.equal(firstPageA.totalCount, 1);
			assert.deepEqual(
				firstPageA.items.map(({ product }) => product.id),
				["unlinked"],
			);
			assert.equal(firstPageA.nextOffset, null);

			const firstPageB = await accountB.run(() =>
				getPaginatedSearchResults({ data: filtered }),
			);
			assert.equal(firstPageB.totalCount, 2);
			assert.deepEqual(
				firstPageB.items.map(({ product }) => product.id),
				["one"],
			);
			assert.equal(firstPageB.nextOffset, 1);
			const nextPageB = await accountB.run(() =>
				getPaginatedSearchResults({ data: { ...filtered, offset: 1 } }),
			);
			assert.deepEqual(
				nextPageB.items.map(({ product }) => product.id),
				["unlinked"],
			);
			assert.equal(nextPageB.nextOffset, null);
		},
	);

	await t.test(
		"text, store, score and category filters compose with exclusions",
		async () => {
			const filters = {
				q: "sarata",
				storeId: "beta",
				categoryId: "dairy",
				score: "gold" as const,
			};
			const unfiltered = await getSearchResults({ data: filters });
			assert.deepEqual(
				unfiltered.map(({ product }) => product.id),
				["one"],
			);
			const personalFilters = { ...filters, hideFlagged: true };
			const filtered = await accountA.run(() =>
				getSearchResults({ data: personalFilters }),
			);
			assert.deepEqual(filtered, []);
			const filteredPage = await accountA.run(() =>
				getPaginatedSearchResults({
					data: { ...personalFilters, q: "branza", subCategoryIds: ["fresh"] },
				}),
			);
			assert.equal(filteredPage.totalCount, 1);
			assert.deepEqual(
				filteredPage.items.map(({ product }) => product.id),
				["unlinked"],
			);
		},
	);

	await t.test(
		"category previews rank visible products and report visible totals",
		async () => {
			const args = { hideFlagged: true, q: "branza", limitPerCategory: 1 };
			const visible = await accountA.run(() =>
				getSearchCategorySections({ data: args }),
			);
			assert.equal(visible.totalProductsCount, 1);
			assert.deepEqual(
				visible.sections.map(({ category, totalCount, products }) => ({
					category: category.id,
					totalCount,
					products: products.map(({ product }) => product.id),
				})),
				[{ category: "dairy", totalCount: 1, products: ["unlinked"] }],
			);

			const unfiltered = await getSearchCategorySections({
				data: { limitPerCategory: 1 },
			});
			assert.equal(unfiltered.totalProductsCount, 3);
			assert.equal(unfiltered.sections[0]?.totalCount, 3);
			assert.equal(unfiltered.sections[0]?.products[0]?.product.id, "both");
		},
	);

	await t.test(
		"category facets report the same filtered totals as results",
		async () => {
			const args = { q: "branza", hideFlagged: true };
			const visible = await accountA.run(() =>
				getActiveCategories({ data: args }),
			);
			assert.deepEqual(visible, {
				totalProductsCount: 1,
				categories: [
					{ id: "fresh", count: 1 },
					{ id: "dairy", count: 1 },
				],
			});
		},
	);

	await t.test(
		"stores with no matching products keep a count of zero",
		async () => {
			const args = { hideFlagged: true };
			const visible = await accountA.run(() => getStores({ data: args }));
			assert.deepEqual(
				visible.map(({ id, productCount }) => [id, productCount]),
				[
					["alpha", 0],
					["beta", 1],
				],
			);
			const unfiltered = await getStores();
			assert.deepEqual(
				unfiltered.map(({ id, productCount }) => [id, productCount]),
				[
					["alpha", 1],
					["beta", 2],
				],
			);
			const silver = await accountB.run(() =>
				getStores({ data: { ...args, score: "silver" } }),
			);
			assert.deepEqual(
				silver.map(({ id, productCount }) => [id, productCount]),
				[
					["alpha", 0],
					["beta", 0],
				],
			);
		},
	);

	const browseHandlers = [
		getSearchResults,
		getPaginatedSearchResults,
		getSearchCategorySections,
		getActiveCategories,
		getStores,
	];

	await t.test(
		"personal browsing requires a session and disables HTTP caching",
		async () => {
			const args = { q: "branza", score: "gold" as const, hideFlagged: true };
			for (const browse of browseHandlers) {
				const guest = createPostgresRequest();
				await assert.rejects(
					guest.run(() => browse({ data: args })),
					/Unauthorized/,
				);
				assert.equal(guest.state.responseStatus, 401);

				const signedIn = createPostgresRequest("session-a");
				await signedIn.run(() => browse({ data: args }));
				assert.equal(
					signedIn.state.responseHeaders.get("cache-control"),
					"private, no-store",
				);

				const unfiltered = createPostgresRequest();
				await unfiltered.run(() =>
					browse({ data: { ...args, hideFlagged: false } }),
				);
				assert.equal(
					unfiltered.state.responseHeaders.has("cache-control"),
					false,
				);
			}
		},
	);

	await t.test(
		"query clients cache each account separately and invalidate only its filtered queries",
		async () => {
			const searchQueries = await import("../src/queries/search-queries");
			const { activeCategoriesQueryOptions } = await import(
				"../src/queries/product-queries"
			);
			const { storesQueryOptions } = await import(
				"../src/queries/store-queries"
			);
			const {
				searchQueryOptions,
				searchCategorySectionsQueryOptions,
				infiniteSearchQueryOptions,
			} = searchQueries;
			const forAccountA = {
				q: "branza",
				score: "gold" as const,
				browseUserId: "account-a",
			};
			const forAccountB = { ...forAccountA, browseUserId: "account-b" };
			const publicArgs = { q: "branza", score: "gold" as const };
			const queryClient = new QueryClient();

			const queryA = infiniteSearchQueryOptions(forAccountA);
			const queryB = infiniteSearchQueryOptions(forAccountB);
			const publicQuery = infiniteSearchQueryOptions(publicArgs);
			const [resultsA, resultsB] = await Promise.all([
				accountA.run(() => queryClient.fetchInfiniteQuery(queryA)),
				accountB.run(() => queryClient.fetchInfiniteQuery(queryB)),
			]);
			const publicResults = await queryClient.fetchInfiniteQuery(publicQuery);
			assert.deepEqual(
				resultsA.pages[0]?.items.map(({ product }) => product.id),
				["unlinked"],
			);
			assert.deepEqual(
				resultsB.pages[0]?.items.map(({ product }) => product.id),
				["one", "unlinked"],
			);
			assert.deepEqual(
				publicResults.pages[0]?.items.map(({ product }) => product.id),
				["one", "unlinked"],
			);

			const otherQueryFactories = [
				searchQueryOptions,
				searchCategorySectionsQueryOptions,
				activeCategoriesQueryOptions,
				storesQueryOptions,
			];
			for (const queryOptions of otherQueryFactories) {
				const privateA = queryOptions(forAccountA);
				const privateB = queryOptions(forAccountB);
				const publicOptions = queryOptions(publicArgs);
				assert.notDeepEqual(privateA.queryKey, privateB.queryKey);
				assert.notDeepEqual(privateB.queryKey, publicOptions.queryKey);
				assert.equal(
					searchQueries.matchesBrowseUser(privateA.queryKey, "account-a"),
					true,
				);
				assert.equal(
					searchQueries.matchesBrowseUser(privateB.queryKey, "account-a"),
					false,
				);
				assert.equal(
					searchQueries.matchesBrowseUser(publicOptions.queryKey, "account-a"),
					false,
				);
			}

			await queryClient.invalidateQueries({
				predicate: ({ queryKey }) =>
					searchQueries.matchesBrowseUser(queryKey, "account-a"),
			});
			assert.equal(
				queryClient.getQueryState(queryA.queryKey)?.isInvalidated,
				true,
			);
			assert.equal(
				queryClient.getQueryState(queryB.queryKey)?.isInvalidated,
				false,
			);
			assert.equal(
				queryClient.getQueryState(publicQuery.queryKey)?.isInvalidated,
				false,
			);
		},
	);

	await t.test(
		"a different cache ID never becomes request data or overrides the session",
		async () => {
			const searchQueries = await import("../src/queries/search-queries");
			const { activeCategoriesQueryOptions } = await import(
				"../src/queries/product-queries"
			);
			const { storesQueryOptions } = await import(
				"../src/queries/store-queries"
			);
			const queryClient = new QueryClient();
			const args = {
				q: "branza",
				score: "gold" as const,
				browseUserId: "account-b",
			};
			const sessionA = createPostgresRequest("session-a");

			const result = await sessionA.run(() =>
				queryClient.fetchQuery(searchQueries.searchQueryOptions(args)),
			);
			assert.deepEqual(
				result.map(({ product }) => product.id),
				["unlinked"],
			);

			await sessionA.run(() =>
				queryClient.fetchInfiniteQuery(
					searchQueries.infiniteSearchQueryOptions(args),
				),
			);
			await sessionA.run(() =>
				queryClient.fetchQuery(
					searchQueries.searchCategorySectionsQueryOptions(args),
				),
			);
			await sessionA.run(() =>
				queryClient.fetchQuery(activeCategoriesQueryOptions(args)),
			);
			await sessionA.run(() =>
				queryClient.fetchQuery(storesQueryOptions(args)),
			);
			const browsingRequests = sessionA.state.requestData.filter(
				(data) => data !== undefined,
			);
			assert.equal(browsingRequests.length, 5);
			for (const data of browsingRequests) {
				assert.ok(
					data !== null && typeof data === "object" && "hideFlagged" in data,
				);
				assert.equal(data.hideFlagged, true);
				assert.doesNotMatch(JSON.stringify(data), /account-b/);
			}
		},
	);
});
