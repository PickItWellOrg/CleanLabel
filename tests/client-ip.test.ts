import assert from "node:assert/strict";
import { test } from "node:test";
import { getIP } from "@better-auth/core/utils/ip";
import { CLIENT_IP_HEADERS } from "../src/lib/client-ip";

const options = {
	advanced: { ipAddress: { ipAddressHeaders: CLIENT_IP_HEADERS } },
};
const ip = (headers: Record<string, string>) =>
	getIP(new Headers(headers), options);

test("CLIENT_IP_HEADERS trusts only Railway's x-real-ip header", () => {
	assert.deepEqual(CLIENT_IP_HEADERS, ["x-real-ip"]);
	assert.equal(
		ip({
			"x-real-ip": "203.0.113.7",
			"cf-connecting-ip": "1.2.3.4",
			"x-forwarded-for": "5.6.7.8",
		}),
		"203.0.113.7",
	);
});

test("spoofed headers alone never select a rate-limit bucket", () => {
	const fallback = ip({});
	assert.notEqual(fallback, "1.2.3.4");
	assert.notEqual(fallback, "9.9.9.9");
	assert.equal(
		ip({ "cf-connecting-ip": "1.2.3.4" }),
		ip({ "cf-connecting-ip": "9.9.9.9" }),
	);
	assert.equal(ip({ "cf-connecting-ip": "1.2.3.4" }), fallback);
	assert.equal(
		ip({ "x-forwarded-for": "1.2.3.4" }),
		ip({ "x-forwarded-for": "9.9.9.9" }),
	);
	assert.equal(ip({ "x-forwarded-for": "1.2.3.4" }), fallback);
});
