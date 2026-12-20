import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createPostgresFixture,
	createPostgresRequest,
} from "./fixtures/postgres";

test("search and pagination inputs are bounded and escape LIKE wildcards", async (t) => {
	const client = await createPostgresFixture(t);
	await client.exec(`
		INSERT INTO "user" (id, name, email, role) VALUES
			('admin', 'Admin', 'admin@example.test', 'admin'),
			('shopper-1', 'Shopper 1', 'shopper1@example.test', 'client'),
			('shopper-2', 'Shopper 2', 'shopper2@example.test', 'client'),
			('shopper-3', 'Shopper 3', 'shopper3@example.test', 'client'),
			('shopper-4', 'Shopper 4', 'shopper4@example.test', 'client');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('admin-session', 'admin-token', 'admin', now(), now() + interval '1 day');
		INSERT INTO ingredients (id, name) VALUES
			('pct', '100% cacao'),
			('und', 'a_b'),
			('bsl', 'c\\d'),
			('plain', 'sugar');
		INSERT INTO categories (id, name) VALUES
			('pct', '100% cacao'),
			('und', 'a_b'),
			('bsl', 'c\\d'),
			('plain', 'sugar');
		INSERT INTO products (id, name, brand, score, status, submitted_by_id) VALUES
			('pct', '100% cacao', 'Brand', 'gold', 'approved', 'admin'),
			('und', 'a_b', 'Brand', 'gold', 'approved', 'admin'),
			('bsl', 'c\\d', 'Brand', 'gold', 'approved', 'admin'),
			('plain', 'sugar', 'Brand', 'gold', 'approved', 'admin');
		INSERT INTO product_error_reports (id, product_id, submitted_by_id, details, status) VALUES
			('pct', 'plain', 'shopper-1', '100% cacao', 'open'),
			('und', 'plain', 'shopper-2', 'a_b', 'open'),
			('bsl', 'plain', 'shopper-3', 'c\\d', 'open'),
			('plain', 'plain', 'shopper-4', 'sugar', 'open');
	`);

	const { getCategories, getActiveCategories } = await import(
		"../src/server/category-functions"
	);
	const { getIngredients } = await import("../src/server/ingredient-functions");
	const { getAllProducts } = await import("../src/server/product-functions");
	const { getProductErrorReports } = await import(
		"../src/server/error-report-functions"
	);
	const { getPaginatedSearchResults, getSearchCategorySections } = await import(
		"../src/server/search-functions"
	);

	const asAdmin =
		<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) =>
		(args: TArgs) =>
			createPostgresRequest("admin-token").run(() => fn(args));

	await t.test(
		"list endpoints reject out-of-range pagination and filter strings",
		async () => {
			for (const list of [
				getCategories,
				getIngredients,
				asAdmin(getAllProducts),
			]) {
				for (const bad of [
					{ pageIndex: -1 },
					{ pageIndex: 0.5 },
					{ pageIndex: 10_001 },
					{ pageSize: 0 },
					{ pageSize: 1001 },
					{ globalFilter: "x".repeat(201) },
				]) {
					await assert.rejects(async () => list({ data: bad }), {
						name: "ZodError",
					});
				}
				await list({ data: { pageSize: 1000 } });
			}
		},
	);

	await t.test(
		"public search endpoints reject long queries and oversized subCategoryIds",
		async () => {
			const tooLongQ = "x".repeat(201);
			for (const searchFn of [
				getPaginatedSearchResults,
				getSearchCategorySections,
				getActiveCategories,
			]) {
				await assert.rejects(async () => searchFn({ data: { q: tooLongQ } }), {
					name: "ZodError",
				});
			}

			await assert.rejects(
				async () =>
					getPaginatedSearchResults({
						data: {
							subCategoryIds: Array.from({ length: 101 }, (_, i) => `c-${i}`),
						},
					}),
				{ name: "ZodError" },
			);

			await assert.rejects(
				async () =>
					getPaginatedSearchResults({
						data: {
							subCategoryIds: ["x".repeat(101)],
						},
					}),
				{ name: "ZodError" },
			);
		},
	);

	await t.test(
		"getProductErrorReports bounds globalFilter and keeps pageSize max of 100",
		async () => {
			const listReports = asAdmin(getProductErrorReports);
			for (const bad of [
				{ pageIndex: -1 },
				{ pageIndex: 0.5 },
				{ pageIndex: 10_001 },
				{ pageSize: 0 },
				{ pageSize: 101 },
				{ globalFilter: "x".repeat(201) },
			]) {
				await assert.rejects(async () => listReports({ data: bad }), {
					name: "ZodError",
				});
			}
			await listReports({ data: { pageSize: 100 } });
		},
	);

	await t.test("filters treat %, _ and \\ literally", async () => {
		const cases: Array<[string, string[]]> = [
			["%", ["100% cacao"]],
			["_", ["a_b"]],
			["\\", ["c\\d"]],
		];

		for (const [filter, expected] of cases) {
			const ingredientRows = await getIngredients({
				data: { globalFilter: filter },
			});
			assert.deepEqual(
				ingredientRows.data.map((row) => row.name),
				expected,
			);

			const categoryRows = await getCategories({
				data: { globalFilter: filter },
			});
			assert.deepEqual(
				categoryRows.data.map((row) => row.name),
				expected,
			);

			const productRows = await asAdmin(getAllProducts)({
				data: { globalFilter: filter },
			});
			assert.deepEqual(
				productRows.data.map((row) => row.product.name),
				expected,
			);

			const reportRows = await asAdmin(getProductErrorReports)({
				data: { globalFilter: filter },
			});
			assert.deepEqual(
				reportRows.data.map((row) => row.details),
				expected,
			);
		}
	});
});
