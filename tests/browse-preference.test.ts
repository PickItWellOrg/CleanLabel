import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import {
	readBrowsePreference,
	reconcileBrowsePreference,
	setBrowsePreference,
	subscribeBrowsePreference,
} from "../src/lib/browse-preference";
import {
	createPostgresFixture,
	createPostgresRequest,
} from "./fixtures/postgres";

function browser(t: TestContext) {
	const entries = new Map<string, string>();
	const localStorage = {
		getItem: (key: string) => entries.get(key) ?? null,
		setItem: (key: string, value: string) => entries.set(key, value),
		removeItem: (key: string) => entries.delete(key),
	};
	Object.defineProperty(globalThis, "window", {
		configurable: true,
		value: { localStorage },
	});
	t.after(() => {
		Reflect.deleteProperty(globalThis, "window");
	});
	return localStorage;
}

async function reload() {
	const url = new URL("../src/lib/browse-preference.ts", import.meta.url);
	url.search = crypto.randomUUID();
	return import(url.href) as Promise<
		typeof import("../src/lib/browse-preference")
	>;
}

test("server rendering cannot retain a browser preference", () => {
	setBrowsePreference("server", true);
	assert.equal(readBrowsePreference("server"), false);
});

test("starts off and persists separately per account across reload and clear", async (t) => {
	browser(t);
	assert.equal(readBrowsePreference("alice"), false);
	setBrowsePreference("alice", true);
	const next = await reload();
	assert.equal(next.readBrowsePreference("alice"), true);
	assert.equal(next.readBrowsePreference("bob"), false);
	next.setBrowsePreference("bob", true);
	next.setBrowsePreference("alice", false);
	const afterClear = await reload();
	assert.equal(afterClear.readBrowsePreference("alice"), false);
	assert.equal(afterClear.readBrowsePreference("bob"), true);
});

test("a blocked storage getter keeps changes in memory for the current page", (t) => {
	browser(t);
	Object.defineProperty(window, "localStorage", {
		get() {
			throw new Error("blocked");
		},
	});
	const values: boolean[] = [];
	const unsubscribe = subscribeBrowsePreference(() => {
		values.push(readBrowsePreference("blocked"));
	});
	setBrowsePreference("blocked", true);
	assert.equal(readBrowsePreference("other"), false);
	setBrowsePreference("blocked", false);
	unsubscribe();
	assert.deepEqual(values, [true, false]);
});

test("writes remain available when only storage reads fail", (t) => {
	const storage = browser(t);
	storage.getItem = () => {
		throw new Error("blocked");
	};
	setBrowsePreference("write-only", true);
	assert.equal(readBrowsePreference("write-only"), true);
});

test("failed writes take precedence over a stale saved choice", (t) => {
	const storage = browser(t);
	setBrowsePreference("quota", true);
	storage.removeItem = () => {
		throw new Error("read only");
	};
	setBrowsePreference("quota", false);
	assert.equal(readBrowsePreference("quota"), false);
});

test("only a confirmed last removal clears the saved preference", async (t) => {
	browser(t);
	setBrowsePreference("alice", true);
	reconcileBrowsePreference("alice", undefined);
	assert.equal(readBrowsePreference("alice"), true);
	reconcileBrowsePreference("alice", 1);
	assert.equal(readBrowsePreference("alice"), true);
	reconcileBrowsePreference("alice", 0);
	reconcileBrowsePreference("alice", 1);
	assert.equal((await reload()).readBrowsePreference("alice"), false);
});

test("profile edits discard stale personal results and isolate exclusions by account", async (t) => {
	await createPostgresFixture(t);
	const { refreshExcludedIngredients, userExcludedIngredientsQueryOptions } =
		await import("../src/queries/profile-queries");
	const client = new QueryClient();
	const alice = userExcludedIngredientsQueryOptions("alice").queryKey;
	const bob = userExcludedIngredientsQueryOptions("bob").queryKey;
	const sugar = { id: "sugar", name: "zahăr" };
	const milk = { id: "milk", name: "lapte" };
	client.setQueryData(alice, [sugar]);
	client.setQueryData(bob, []);
	const personal = ["stores", { browseUserId: "alice" }];
	const other = ["stores", { browseUserId: "bob" }];
	const pending = ["activeCategories", { browseUserId: "alice" }];
	client.setQueryData(personal, "old");
	client.setQueryData(other, "unaffected");
	client.setQueryData(["stores"], "public");
	let resolve!: (value: string) => void;
	const request = new Promise<string>((done) => {
		resolve = done;
	});
	const oldResults = client
		.fetchQuery({ queryKey: pending, queryFn: () => request })
		.catch(() => undefined);
	const oldExclusions = client
		.fetchQuery({
			queryKey: alice,
			queryFn: async () => {
				await request;
				return [sugar];
			},
		})
		.catch(() => undefined);
	await refreshExcludedIngredients(client, "alice", {
		status: "added",
		exclusions: [sugar, milk],
	});
	resolve("old");
	await Promise.all([oldResults, oldExclusions]);
	assert.equal(client.getQueryData(personal), undefined);
	assert.equal(client.getQueryData(pending), undefined);
	assert.equal(client.getQueryData(other), "unaffected");
	assert.equal(client.getQueryData(["stores"]), "public");
	assert.deepEqual(client.getQueryData(alice), [sugar, milk]);
	assert.equal(client.getQueryState(alice)?.isInvalidated, true);
	assert.deepEqual(client.getQueryData(bob), []);
	client.clear();
});

async function setupExclusions(t: TestContext) {
	const database = await createPostgresFixture(t);
	await database.exec(`
		INSERT INTO "user" (id, name, email) VALUES
			('alice', 'Alice', 'alice@example.test'),
			('bob', 'Bob', 'bob@example.test');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('a', 'session-a', 'alice', now(), now() + interval '1 day');
		INSERT INTO ingredients (id, name) VALUES
			('sugar', 'zahăr'), ('milk', 'lapte'), ('cocoa', 'cacao');
		INSERT INTO user_excluded_ingredients (user_id, ingredient_id) VALUES
			('alice', 'sugar'), ('alice', 'milk'), ('bob', 'milk');
	`);
	return createPostgresRequest("session-a");
}

test("confirmed exclusions and the last removal survive a failed list refresh", async (t) => {
	const request = await setupExclusions(t);
	const { setExcludedIngredient } = await import(
		"../src/server/profile-functions"
	);
	const { refreshExcludedIngredients, userExcludedIngredientsQueryOptions } =
		await import("../src/queries/profile-queries");
	browser(t);
	setBrowsePreference("alice", true);
	setBrowsePreference("bob", true);
	const client = new QueryClient();
	const alice = userExcludedIngredientsQueryOptions("alice").queryKey;
	client.setQueryData(alice, [
		{ id: "milk", name: "lapte" },
		{ id: "sugar", name: "zahăr" },
	]);
	const observer = new QueryObserver(client, {
		queryKey: alice,
		retry: false,
		staleTime: Infinity,
		queryFn: async () => {
			throw new Error("list unavailable");
		},
	});
	const unsubscribe = observer.subscribe(() => {});
	t.after(() => {
		unsubscribe();
		client.clear();
	});
	const edit = async (ingredientId: string, action: "add" | "remove") => {
		const result = await request.run(() =>
			setExcludedIngredient({ data: { ingredientId, action } }),
		);
		await refreshExcludedIngredients(client, "alice", result);
	};
	await assert.rejects(edit("invalid", "add"));
	assert.equal(readBrowsePreference("alice"), true);
	await edit("sugar", "remove");
	assert.equal(readBrowsePreference("alice"), true);
	assert.equal(client.getQueryState(alice)?.status, "error");
	assert.deepEqual(client.getQueryData(alice), [{ id: "milk", name: "lapte" }]);
	await edit("milk", "remove");
	assert.equal(client.getQueryState(alice)?.status, "error");
	assert.deepEqual(client.getQueryData(alice), []);
	assert.equal((await reload()).readBrowsePreference("alice"), false);
	assert.equal(readBrowsePreference("bob"), true);
	await edit("sugar", "add");
	assert.deepEqual(client.getQueryData(alice), [
		{ id: "sugar", name: "zahăr" },
	]);
	assert.equal(readBrowsePreference("alice"), false);
});

test("overlapping edits leave the ingredient in the requested state", async (t) => {
	const request = await setupExclusions(t);
	const { setExcludedIngredient, getUserExcludedIngredients } = await import(
		"../src/server/profile-functions"
	);
	const edit = (ingredientId: string, action: "add" | "remove") =>
		request.run(() =>
			setExcludedIngredient({ data: { ingredientId, action } }),
		);
	const ids = async () => {
		const rows = await request.run(() => getUserExcludedIngredients());
		return rows.map((row) => row.id);
	};

	await t.test(
		"two removals keep the ingredient off the exclusion list",
		async () => {
			const results = await Promise.all([
				edit("milk", "remove"),
				edit("milk", "remove"),
			]);
			assert.deepEqual(await ids(), ["sugar"]);
			assert.deepEqual(results, [
				{ status: "removed", exclusions: [{ id: "sugar", name: "zahăr" }] },
				{ status: "removed", exclusions: [{ id: "sugar", name: "zahăr" }] },
			]);
		},
	);
	await t.test("two additions leave one saved exclusion", async () => {
		await Promise.all([edit("cocoa", "add"), edit("cocoa", "add")]);
		assert.deepEqual(
			(await ids()).filter((id) => id === "cocoa"),
			["cocoa"],
		);
	});
});
