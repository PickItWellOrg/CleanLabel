import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeRedirectPath } from "../src/lib/redirect-path";

test("sanitizeRedirectPath rejects unsafe, external, control-char, and auth-loop paths", () => {
	const rejected = [
		undefined,
		"",
		"app",
		" /app",
		"https://evil.com",
		"//evil.com",
		"///evil.com",
		"/\\evil.com",
		"/app\\x",
		"/\u0000/evil.com",
		"/\t/evil.com",
		"/\n/evil.com",
		"/app\r\nx",
		"/\u007f/evil.com",
		"/.//evil.com",
		"/x/..//evil.com",
		"/%2e//evil.com",
		"/login",
		"/signup?redirect=/app",
		"/app/../login",
		"/app/../signup",
	];

	for (const value of rejected) {
		assert.equal(sanitizeRedirectPath(value), "/app", JSON.stringify(value));
	}
});

test("sanitizeRedirectPath preserves safe relative paths with query and hash", () => {
	assert.equal(
		sanitizeRedirectPath("/app/search?q=a%20b#top"),
		"/app/search?q=a%20b#top",
	);
	assert.equal(sanitizeRedirectPath("/app?next=//x"), "/app?next=//x");
	assert.equal(sanitizeRedirectPath("/"), "/");
	assert.equal(sanitizeRedirectPath("/app/products/123"), "/app/products/123");
});
