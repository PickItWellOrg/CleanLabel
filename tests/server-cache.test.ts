import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildSearchPageCacheKey,
	createServerCache,
} from "../src/lib/server-cache.server";

test("server cache deduplicates concurrent loads and expires entries", async () => {
	const cache = createServerCache({ bypass: () => false });
	let calls = 0;
	let resolveLoad!: (value: string) => void;
	const deferred = new Promise<string>((resolve) => {
		resolveLoad = resolve;
	});

	const load = () =>
		cache.getOrSet("home:all", ["catalog"], 40, async () => {
			calls += 1;
			return deferred;
		});

	const p1 = load();
	const p2 = load();
	resolveLoad("fresh");

	assert.deepEqual(await Promise.all([p1, p2]), ["fresh", "fresh"]);
	assert.equal(calls, 1);

	assert.equal(await load(), "fresh");
	assert.equal(calls, 1);

	await new Promise((resolve) => setTimeout(resolve, 60));

	const afterExpiry = await cache.getOrSet(
		"home:all",
		["catalog"],
		1000,
		async () => {
			calls += 1;
			return "reloaded";
		},
	);
	assert.equal(afterExpiry, "reloaded");
	assert.equal(calls, 2);
});

test("tag invalidation drops matching entries and prevents stale in-flight writes", async () => {
	const cache = createServerCache({ bypass: () => false });
	cache.set("k1", "v1", ["catalog"], 60_000);
	cache.set("k2", "v2", ["ingredients"], 60_000);

	let resolveSlow!: (value: string) => void;
	const slowRead = cache.getOrSet(
		"k3",
		["catalog"],
		60_000,
		() =>
			new Promise<string>((resolve) => {
				resolveSlow = resolve;
			}),
	);

	cache.invalidateTags("catalog");
	assert.equal(cache.get("k1"), undefined);
	assert.equal(cache.get("k2"), "v2");

	resolveSlow("stale-value");
	assert.equal(await slowRead, "stale-value");
	// Must not have been written back into cache after invalidation occurred mid-flight.
	assert.equal(cache.get("k3"), undefined);
});

test("LRU eviction caps memory usage to maxEntries", () => {
	const cache = createServerCache({ maxEntries: 2, bypass: () => false });
	cache.set("a", 1, ["t"], 60_000);
	cache.set("b", 2, ["t"], 60_000);
	// Touch "a" so "b" becomes least-recently used
	assert.equal(cache.get("a"), 1);
	cache.set("c", 3, ["t"], 60_000);

	assert.equal(cache.get("a"), 1);
	assert.equal(cache.get("b"), undefined);
	assert.equal(cache.get("c"), 3);
});

test("invalidating catalog and ingredients drops both together, while ingredients alone leaves catalog intact", () => {
	const cache = createServerCache({ bypass: () => false });
	const seed = () => {
		cache.set("product:details:1", { id: "1" }, ["catalog"], 60_000);
		cache.set("home:all", { sections: [] }, ["catalog"], 60_000);
		cache.set("searchPage:abc", { rows: [] }, ["catalog"], 60_000);
		cache.set("searchSections:all", { sections: [] }, ["catalog"], 60_000);
		cache.set(
			"ingredients:choices",
			[{ id: "i1", name: "Salt" }],
			["ingredients"],
			60_000,
		);
	};

	seed();
	cache.invalidateTags("ingredients");
	assert.deepEqual(cache.get("product:details:1"), { id: "1" });
	assert.deepEqual(cache.get("home:all"), { sections: [] });
	assert.deepEqual(cache.get("searchPage:abc"), { rows: [] });
	assert.deepEqual(cache.get("searchSections:all"), { sections: [] });
	assert.equal(cache.get("ingredients:choices"), undefined);

	seed();
	cache.invalidateTags("catalog", "categories");
	cache.invalidateTags("ingredients");
	assert.equal(cache.get("product:details:1"), undefined);
	assert.equal(cache.get("home:all"), undefined);
	assert.equal(cache.get("searchPage:abc"), undefined);
	assert.equal(cache.get("searchSections:all"), undefined);
	assert.equal(cache.get("ingredients:choices"), undefined);
});

test("getOrSet respects shouldCache and still guards against concurrent invalidation", async () => {
	type ProductStatusRow = { id: string; status: "approved" | "pending_review" };
	const cache = createServerCache({ bypass: () => false });
	let calls = 0;

	const pending = await cache.getOrSet<ProductStatusRow>(
		"product:details:pending",
		["catalog"],
		60_000,
		async () => {
			calls += 1;
			return { id: "pending", status: "pending_review" };
		},
		{ shouldCache: (result) => result.status === "approved" },
	);
	assert.equal(pending.status, "pending_review");
	assert.equal(cache.get("product:details:pending"), undefined);
	assert.equal(calls, 1);

	let resolveApproved!: (value: ProductStatusRow) => void;
	const inFlight = cache.getOrSet<ProductStatusRow>(
		"product:details:approved",
		["catalog"],
		60_000,
		() =>
			new Promise<ProductStatusRow>((resolve) => {
				resolveApproved = resolve;
			}),
		{ shouldCache: (result) => result.status === "approved" },
	);

	// Concurrent admin edit/unapprove invalidates catalog before the cold read settles.
	cache.invalidateTags("catalog");
	resolveApproved({ id: "approved", status: "approved" });

	const resolved = await inFlight;
	assert.equal(resolved.id, "approved");
	assert.equal(cache.get("product:details:approved"), undefined);

	// Subsequent approved load populates the cache normally.
	const fresh = await cache.getOrSet<ProductStatusRow>(
		"product:details:approved",
		["catalog"],
		60_000,
		async () => ({ id: "approved", status: "approved" }),
		{ shouldCache: (result) => result.status === "approved" },
	);
	assert.deepEqual(cache.get("product:details:approved"), fresh);
});

test("buildSearchPageCacheKey normalizes subCategoryIds order, duplicates, and empty filter strings", () => {
	const ids = ["cat-b", "cat-a"];
	const keyA = buildSearchPageCacheKey({
		categoryId: "main",
		subCategoryIds: ids,
		limit: 20,
		offset: 0,
	});
	const keyB = buildSearchPageCacheKey({
		categoryId: "main",
		subCategoryIds: ["cat-a", "cat-b", "cat-a"],
		limit: 20,
		offset: 0,
	});
	const keyEmpty = buildSearchPageCacheKey({
		storeId: "",
		categoryId: "",
		score: "",
		subCategoryIds: [],
		limit: 20,
		offset: 0,
	});
	const keyMissing = buildSearchPageCacheKey({
		limit: 20,
		offset: 0,
	});

	assert.equal(keyA, keyB);
	assert.deepEqual(ids, ["cat-b", "cat-a"]);
	assert.equal(keyEmpty, keyMissing);
});
