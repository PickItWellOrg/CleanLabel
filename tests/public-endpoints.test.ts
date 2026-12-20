import assert from "node:assert/strict";
import { test } from "node:test";

const MAX_BYTES = 256 * 1024;

function svixHeaders(overrides: Record<string, string | undefined> = {}) {
	const headers = new Headers({
		"content-type": "application/json",
		"svix-id": "msg_123",
		"svix-timestamp": "1700000000",
		"svix-signature": "v1,signature",
	});
	for (const [key, value] of Object.entries(overrides)) {
		if (value === undefined) {
			headers.delete(key);
		} else {
			headers.set(key, value);
		}
	}
	return headers;
}

test("readSvixRequest validates headers before reading the body", async () => {
	const { readSvixRequest } = await import("../src/server/svix-request.server");

	for (const missing of ["svix-id", "svix-timestamp", "svix-signature"]) {
		const request = new Request("https://pickitwell.ro/api/webhooks/resend", {
			method: "POST",
			headers: svixHeaders({ [missing]: undefined }),
			body: JSON.stringify({ type: "email.bounced" }),
		});

		const result = await readSvixRequest(request);
		assert.ok(result instanceof Response, `expected Response when missing ${missing}`);
		assert.equal(result.status, 400);
		assert.equal(await result.text(), "Missing signature headers");
		assert.equal(request.bodyUsed, false);
	}
});

test("readSvixRequest rejects bodies over 256 KB with 413", async () => {
	const { readSvixRequest } = await import("../src/server/svix-request.server");

	const oversized = new Request("https://pickitwell.ro/api/webhooks/resend", {
		method: "POST",
		headers: svixHeaders(),
		body: "a".repeat(MAX_BYTES + 1),
	});

	const result = await readSvixRequest(oversized);
	assert.ok(result instanceof Response);
	assert.equal(result.status, 413);
});

test("readSvixRequest returns the exact payload text and headers", async () => {
	const { readSvixRequest } = await import("../src/server/svix-request.server");

	const rawBody = '  { "note": "fără zahăr", "gap":   1 }\n';
	const request = new Request("https://pickitwell.ro/api/webhooks/resend", {
		method: "POST",
		headers: svixHeaders(),
		body: rawBody,
	});

	const result = await readSvixRequest(request);
	assert.ok(!(result instanceof Response));
	assert.equal(result.payload, rawBody);
	assert.deepEqual(result.headers, {
		id: "msg_123",
		timestamp: "1700000000",
		signature: "v1,signature",
	});
});

test("robots.txt varies by Host and X-Forwarded-Host", async () => {
	const { Route } = await import("../src/routes/robots[.]txt");
	const getHandler = Route.options.server?.handlers && (
		Route.options.server.handlers as {
			GET: (ctx: { request: Request }) => Promise<Response>;
		}
	).GET;
	assert.ok(getHandler);

	const response = await getHandler({
		request: new Request("https://pickitwell.ro/robots.txt", {
			headers: { host: "pickitwell.ro" },
		}),
	});
	assert.equal(response.status, 200);
	assert.equal(response.headers.get("Vary"), "Host, X-Forwarded-Host");
});
