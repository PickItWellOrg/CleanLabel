import assert from "node:assert/strict";
import { test } from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { maskEmail } from "../src/lib/mask-email";
import {
	clampProfileFields,
	PROFILE_NAME_MAX,
	profileFieldHooks,
} from "../src/lib/profile-fields";

test("clampProfileFields clamps profile fields and leaves absent or unrelated fields alone", () => {
	assert.equal(PROFILE_NAME_MAX, 100);
	assert.deepEqual(clampProfileFields({ firstName: "a".repeat(500) }), {
		firstName: "a".repeat(100),
	});
	assert.deepEqual(clampProfileFields({ lastName: "b".repeat(500) }), {
		lastName: "b".repeat(100),
	});
	assert.deepEqual(clampProfileFields({ name: "a".repeat(500) }), {
		name: "a".repeat(200),
	});
	assert.deepEqual(
		clampProfileFields({ image: `https://x/${"a".repeat(3000)}` }),
		{ image: null },
	);
	const okImage = `https://x/${"a".repeat(2048 - "https://x/".length)}`;
	assert.deepEqual(clampProfileFields({ image: okImage }), { image: okImage });

	// absent fields stay absent; null and undefined values are preserved; unrelated fields are not returned
	assert.deepEqual(clampProfileFields({ role: "client", lastName: null }), {
		lastName: null,
	});
	const withUndefined = clampProfileFields({ firstName: undefined });
	assert.equal("firstName" in withUndefined, true);
	assert.equal(withUndefined.firstName, undefined);
	assert.equal("lastName" in withUndefined, false);
	assert.equal("name" in withUndefined, false);
	assert.equal("image" in withUndefined, false);
});

test("maskEmail hides the local part and handles invalid input", () => {
	assert.equal(maskEmail("serban@example.com"), "s***@example.com");
	assert.equal(maskEmail("not-an-email"), "***");
	assert.equal(maskEmail("@example.com"), "***");
	assert.equal(maskEmail("serban@"), "***");
	assert.equal(maskEmail(""), "***");
});

test("profile hooks clamp on sign-up and on partial updates", async () => {
	const db: Record<string, Record<string, unknown>[]> = {
		user: [],
		session: [],
		account: [],
		verification: [],
	};

	const auth = betterAuth({
		database: memoryAdapter(db),
		baseURL: "http://localhost:3000",
		secret: "test-secret-that-is-at-least-32-characters-long",
		emailAndPassword: { enabled: true },
		user: {
			additionalFields: {
				firstName: { type: "string", required: false },
				lastName: { type: "string", required: false },
			},
		},
		databaseHooks: { user: profileFieldHooks },
	});

	const signUp = await auth.api.signUpEmail({
		body: {
			email: "alice@example.com",
			password: "correct-horse-battery-staple",
			name: "n".repeat(500),
			firstName: "a".repeat(500),
			lastName: "Keep",
			image: `https://x/${"i".repeat(3000)}`,
		},
		returnHeaders: true,
	});

	assert.equal(db.user.length, 1);
	assert.equal(db.user[0].name, "n".repeat(200));
	assert.equal(db.user[0].firstName, "a".repeat(100));
	assert.equal(db.user[0].lastName, "Keep");
	assert.equal(db.user[0].image, null);

	const cookie = signUp.headers.getSetCookie().join("; ");
	await auth.api.updateUser({
		headers: new Headers({ cookie }),
		body: {
			firstName: "b".repeat(500),
		},
	});

	assert.equal(db.user[0].firstName, "b".repeat(100));
	assert.equal(db.user[0].lastName, "Keep");
	assert.equal(db.user[0].name, "n".repeat(200));

	const partialHookResult = await profileFieldHooks.update.before({
		firstName: "c".repeat(150),
	});
	assert.deepEqual(partialHookResult, {
		data: { firstName: "c".repeat(100) },
	});
	assert.equal("lastName" in partialHookResult.data, false);
	assert.equal("name" in partialHookResult.data, false);
	assert.equal("image" in partialHookResult.data, false);
});
