import assert from "node:assert/strict";
import { test } from "node:test";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { ZodError } from "zod";
import { createPostgresFixture, db } from "./fixtures/postgres";

test("database errors are sanitized for clients and logs", async (t) => {
	await createPostgresFixture(t);

	const {
		describeDatabaseError,
		toClientError,
		toLoggableError,
		withClientSafeErrors,
	} = await import("../src/lib/server-error");
	const { userFavoriteProducts } = await import("../src/db/app-schema");
	const { getPaginatedSearchResults } = await import(
		"../src/server/search-functions"
	);

	let dbError: unknown;
	try {
		await db.insert(userFavoriteProducts).values({
			userId: "leak@example.test",
			productId: "missing-product",
		});
	} catch (error) {
		dbError = error;
	}
	assert.ok(dbError, "expected insert into user_favorite_products to fail");

	await t.test("toClientError strips SQL, params, detail, code and cause", () => {
		const safe = toClientError(dbError) as Error;
		assert.ok(safe instanceof Error);
		assert.equal(safe.message, "Internal server error");
		assert.equal(safe.cause, undefined);
		assert.doesNotMatch(
			JSON.stringify(safe, Object.getOwnPropertyNames(safe)),
			/insert into|user_favorite_products|leak@|23503/i,
		);
	});

	await t.test("describeDatabaseError keeps code and safe message only", () => {
		const described = describeDatabaseError(dbError);
		assert.equal(described?.code, "23503");
		assert.match(described?.message ?? "", /violates foreign key constraint/);
		assert.doesNotMatch(JSON.stringify(described), /leak@example\.test/);
		assert.equal(toLoggableError(dbError)?.constructor, Object);
		assert.deepEqual(toLoggableError(dbError), described);
	});

	await t.test("wrapped database errors are sanitized across cause depth", () => {
		const wrapped = new Error("outer wrapper", { cause: dbError });
		const safe = toClientError(wrapped) as Error;
		assert.ok(safe instanceof Error);
		assert.equal(safe.message, "Internal server error");
		assert.equal(safe.cause, undefined);

		const described = describeDatabaseError(wrapped);
		assert.equal(described?.code, "23503");
		assert.doesNotMatch(JSON.stringify(described), /leak@example\.test/);

		// 4 wrappers put Drizzle at depth 4 and its Postgres cause at depth 5 (the limit).
		let atCodeLimit: unknown = dbError;
		for (let i = 0; i < 4; i += 1) {
			atCodeLimit = new Error(`wrap-${i}`, { cause: atCodeLimit });
		}
		assert.equal(describeDatabaseError(atCodeLimit)?.code, "23503");
		assert.equal(
			(toClientError(atCodeLimit) as Error).message,
			"Internal server error",
		);

		// 5 wrappers still match the Drizzle error at depth 5.
		const atDbLimit = new Error("wrap-4", { cause: atCodeLimit });
		assert.equal(
			(toClientError(atDbLimit) as Error).message,
			"Internal server error",
		);
	});

	await t.test("DrizzleQueryError without a cause uses generic message", () => {
		const bare = new DrizzleQueryError("select 1", ["leak@example.test"]);
		const described = describeDatabaseError(bare);
		assert.deepEqual(described, {
			message: "Database error",
			query: "select 1",
		});
		assert.doesNotMatch(JSON.stringify(described), /leak@example\.test/);

		const wrappedBare = new Error("caller message", { cause: bare });
		assert.deepEqual(describeDatabaseError(wrappedBare), {
			message: "Database error",
			query: "select 1",
		});
	});

	await t.test("Postgres detail field is excluded from description and client error", () => {
		const pgError = Object.assign(new Error("duplicate key value violates unique constraint"), {
			code: "23505",
			severity: "ERROR",
			detail: "Key (email)=(leak@example.test) already exists.",
		});
		const described = describeDatabaseError(pgError);
		assert.equal(described?.code, "23505");
		assert.doesNotMatch(JSON.stringify(described), /leak@example\.test|already exists/);

		const safe = toClientError(pgError) as Error;
		assert.equal(safe.message, "Internal server error");
		assert.equal(safe.cause, undefined);
		assert.doesNotMatch(
			JSON.stringify(safe, Object.getOwnPropertyNames(safe)),
			/leak@example\.test|23505|unique constraint/i,
		);
	});

	await t.test("non-database errors pass through as the same reference", () => {
		const plain = new Error("Product not found");
		const response = new Response("nope", { status: 404 });
		const redirectObj = { isRedirect: true, options: { to: "/login" } };
		const zodError = new ZodError([]);
		const notFoundObj = { isNotFound: true };
		const cyclic: Error & { cause?: unknown } = new Error("cycle");
		cyclic.cause = cyclic;

		for (const value of [
			plain,
			response,
			redirectObj,
			zodError,
			notFoundObj,
			null,
			cyclic,
		]) {
			assert.equal(toClientError(value), value);
			assert.equal(toLoggableError(value), value);
			assert.equal(describeDatabaseError(value), null);
		}

		// Cyclic database error also terminates without hanging.
		const cyclicDb: Error & {
			query: string;
			params: unknown[];
			cause?: unknown;
		} = Object.assign(new Error("Failed query: select 1\nparams: secret"), {
			query: "select 1",
			params: ["secret"],
		});
		cyclicDb.cause = cyclicDb;
		const describedCyclic = describeDatabaseError(cyclicDb);
		assert.deepEqual(describedCyclic, {
			message: "Database error",
			query: "select 1",
		});
		assert.doesNotMatch(JSON.stringify(describedCyclic), /secret/);
	});

	await t.test("server functions log database errors without their parameters", async () => {
		const calls: unknown[][] = [];
		const originalConsoleError = console.error;
		console.error = (...args: unknown[]) => {
			calls.push(args);
		};
		try {
			await assert.rejects(
				withClientSafeErrors(() =>
					getPaginatedSearchResults({ data: { q: "\0" } }),
				),
				/^Error: Internal server error$/,
			);
			assert.equal(calls.length, 1);
			assert.match(JSON.stringify(calls[0]), /22021/);

			calls.length = 0;
			await assert.rejects(
				withClientSafeErrors(async () => {
					throw dbError;
				}),
				/^Error: Internal server error$/,
			);
			assert.equal(calls.length, 1);
			assert.doesNotMatch(JSON.stringify(calls[0]), /leak@/);

			calls.length = 0;
			const plain = new Error("Product not found");
			await assert.rejects(
				withClientSafeErrors(async () => {
					throw plain;
				}),
				(error) => error === plain,
			);
			assert.equal(calls.length, 0);
		} finally {
			console.error = originalConsoleError;
		}
	});
});
