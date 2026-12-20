import assert from "node:assert/strict";
import { test } from "node:test";
import {
	searchSchema,
	storesSearchSchema,
} from "../src/lib/browse-search-params";

test("old store links with oversized values open without those values", () => {
	assert.deepEqual(
		storesSearchSchema.parse({
			storeId: "store-1",
			subCategoryId: "x".repeat(101),
			q: "x".repeat(201),
		}),
		{ storeId: "store-1", subCategoryId: undefined, q: undefined },
	);
	assert.equal(
		storesSearchSchema.parse({ subCategoryId: "x".repeat(100) }).subCategoryId,
		"x".repeat(100),
	);
});

test("old search links with oversized values open without those values", () => {
	for (const subCategoryIds of [["x".repeat(101)], Array(101).fill("a")]) {
		assert.deepEqual(
			searchSchema.parse({
				storeId: "store-1",
				subCategoryIds,
				q: "x".repeat(201),
			}),
			{ storeId: "store-1", subCategoryIds: undefined, q: undefined },
		);
	}
});
