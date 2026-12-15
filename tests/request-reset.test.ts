import assert from "node:assert/strict";
import { test } from "node:test";
import { requestReset } from "../src/lib/request-reset";

const redirectTo = "https://example.test/reset-password";
const registeredEmail = "registered@example.test";
const unknownEmail = "unknown@example.test";
const accepted = {
	data: {
		status: true,
		message:
			"If this email exists in our system, check your email for the reset link",
	},
	error: null,
};

test("registered and unknown addresses both receive an accepted result", async (t) => {
	const send = t.mock.fn(
		async (_input: { email: string; redirectTo: string }) => accepted,
	);

	assert.equal(await requestReset(registeredEmail, redirectTo, send), true);
	assert.equal(await requestReset(unknownEmail, redirectTo, send), true);
	assert.deepEqual(
		send.mock.calls.map(({ arguments: args }) => args),
		[
			[{ email: registeredEmail, redirectTo }],
			[{ email: unknownEmail, redirectTo }],
		],
	);
});

test("an auth error response returns a failed result", async () => {
	const send = async () => ({
		data: null,
		error: {
			status: 429,
			statusText: "Too Many Requests",
			message: "Too many requests",
		},
	});

	assert.equal(await requestReset(registeredEmail, redirectTo, send), false);
});

test("a rejected request returns a failed result and can be retried", async (t) => {
	const send = t.mock.fn(async () => accepted);
	send.mock.mockImplementationOnce(async () => {
		throw new TypeError("Failed to fetch");
	});

	assert.equal(await requestReset(registeredEmail, redirectTo, send), false);
	assert.equal(await requestReset(registeredEmail, redirectTo, send), true);
});
