import assert from "node:assert/strict";
import { test } from "node:test";
import { inspect } from "node:util";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { authErrorOptions, handleAuthRequest } from "../src/lib/auth-errors";

const EMAIL = "leak@example.test";

function createAuth(failing: "findOne" | "create" | "reset" | "none") {
	const fail = () => {
		throw new DrizzleQueryError(
			'select "email" from "user" where "email" = $1',
			[EMAIL],
			new Error("connection terminated"),
		);
	};
	const memory = memoryAdapter({
		user: [],
		session: [],
		account: [],
		verification: [],
	});
	return betterAuth({
		database: (options: BetterAuthOptions) => {
			const adapter = memory(options);
			if (failing === "findOne") adapter.findOne = async () => fail();
			if (failing === "create") {
				adapter.create = async () => fail();
				adapter.transaction = async (run) => run(adapter);
			}
			return adapter;
		},
		baseURL: "http://localhost:3000",
		secret: "test-secret-that-is-at-least-32-characters-long",
		emailAndPassword: {
			enabled: true,
			sendResetPassword: async () => {
				if (failing === "reset") fail();
			},
		},
		...authErrorOptions,
	});
}

function post(path: string, body: Record<string, string>) {
	return new Request(`http://localhost:3000/api/auth${path}`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			origin: "http://localhost:3000",
		},
		body: JSON.stringify(body),
	});
}

const credentials = { email: EMAIL, password: "correct-horse-battery" };

function captureLogs(t: test.TestContext) {
	const lines: string[] = [];
	for (const method of ["log", "info", "warn", "error", "debug"] as const) {
		t.mock.method(console, method, (...args: unknown[]) => {
			lines.push(
				args.map((arg) => inspect(arg, { depth: 10 })).join(" "),
			);
		});
	}
	return lines;
}

test("a failed query during sign-in is logged without the address", async (t) => {
	const auth = createAuth("findOne");
	const lines = captureLogs(t);

	const response = await handleAuthRequest(
		auth.handler,
		post("/sign-in/email", credentials),
	);

	assert.equal(response.status, 500);
	assert.doesNotMatch(await response.text(), /leak@|select/);
	assert.match(lines.join("\n"), /connection terminated/);
	assert.doesNotMatch(lines.join("\n"), /leak@/);
});

test("a failed query during sign-up is logged without the address", async (t) => {
	const auth = createAuth("create");
	const lines = captureLogs(t);

	const response = await handleAuthRequest(
		auth.handler,
		post("/sign-up/email", { ...credentials, name: "Shopper" }),
	);

	assert.ok(response.status >= 400);
	assert.doesNotMatch(await response.text(), /leak@|select/);
	assert.match(lines.join("\n"), /connection terminated/);
	assert.doesNotMatch(lines.join("\n"), /leak@/);
});

test("a failed query while sending a reset email is logged without the address", async (t) => {
	const auth = createAuth("reset");
	await auth.api.signUpEmail({ body: { ...credentials, name: "Shopper" } });
	const lines = captureLogs(t);

	const response = await handleAuthRequest(
		auth.handler,
		post("/request-password-reset", { email: EMAIL }),
	);

	assert.doesNotMatch(await response.text(), /leak@|select/);
	assert.match(lines.join("\n"), /connection terminated/);
	assert.doesNotMatch(lines.join("\n"), /leak@/);
});

test("ordinary auth errors keep their response", async (t) => {
	const auth = createAuth("none");
	captureLogs(t);

	const response = await handleAuthRequest(
		auth.handler,
		post("/sign-in/email", credentials),
	);

	assert.equal(response.status, 401);
	assert.equal((await response.json()).code, "INVALID_EMAIL_OR_PASSWORD");
});
