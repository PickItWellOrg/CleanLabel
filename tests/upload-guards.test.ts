import assert from "node:assert/strict";
import { test } from "node:test";
import { S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { requiresCsrfCheck } from "../src/lib/csrf-filter";
import {
	detectRasterFormat,
	readBodyWithLimit,
} from "../src/lib/upload-guards.server";
import { createPostgresFixture } from "./fixtures/postgres";

function makeChunkedStream(chunkSize: number, totalChunks: number) {
	let pulled = 0;
	let cancelled = false;
	const stream = new ReadableStream<Uint8Array>({
		pull(controller) {
			if (pulled >= totalChunks) {
				controller.close();
				return;
			}
			pulled += 1;
			controller.enqueue(new Uint8Array(chunkSize).fill(pulled & 0xff));
		},
		cancel() {
			cancelled = true;
		},
	});
	return {
		stream,
		getPulled: () => pulled,
		isCancelled: () => cancelled,
	};
}

function makeStreamingRequest(
	stream: ReadableStream<Uint8Array>,
	headers?: HeadersInit,
): Request {
	return new Request("http://fixture.test/upload", {
		method: "POST",
		headers,
		body: stream,
		duplex: "half",
	} as RequestInit);
}

test("oversized bodies are refused without buffering them", async () => {
	const declaredTooLarge = makeStreamingRequest(
		makeChunkedStream(1024, 10).stream,
		{ "content-length": String(5 * 1024) },
	);
	assert.equal(await readBodyWithLimit(declaredTooLarge, 4 * 1024), null);
	assert.equal(declaredTooLarge.bodyUsed, false);

	const streamed = makeChunkedStream(1024, 100);
	const noLengthRequest = makeStreamingRequest(streamed.stream);
	assert.equal(await readBodyWithLimit(noLengthRequest, 4 * 1024), null);
	assert.equal(streamed.isCancelled(), true);
	assert.ok(
		streamed.getPulled() <= 6,
		`expected at most 6 chunks pulled, got ${streamed.getPulled()}`,
	);

	const understated = makeChunkedStream(1024, 10);
	const understatedRequest = makeStreamingRequest(understated.stream, {
		"content-length": "10",
	});
	assert.equal(await readBodyWithLimit(understatedRequest, 4 * 1024), null);
	assert.equal(understated.isCancelled(), true);

	const malformed = makeChunkedStream(1024, 10);
	const malformedLengthRequest = makeStreamingRequest(malformed.stream, {
		"content-length": "not-a-number",
	});
	assert.equal(await readBodyWithLimit(malformedLengthRequest, 4 * 1024), null);
	assert.equal(malformed.isCancelled(), true);

	const exactStream = makeChunkedStream(1024, 4);
	const exactRequest = makeStreamingRequest(exactStream.stream, {
		"content-length": String(4 * 1024),
	});
	const exactBytes = await readBodyWithLimit(exactRequest, 4 * 1024);
	assert.ok(exactBytes instanceof Uint8Array);
	assert.equal(exactBytes.byteLength, 4 * 1024);
	assert.equal(exactBytes[0], 1);
	assert.equal(exactBytes[1024], 2);
	assert.equal(exactBytes[2048], 3);
	assert.equal(exactBytes[3072], 4);

	const emptyRequest = new Request("http://fixture.test/upload", {
		method: "POST",
	});
	const emptyBytes = await readBodyWithLimit(emptyRequest, 4 * 1024);
	assert.ok(emptyBytes instanceof Uint8Array);
	assert.equal(emptyBytes.byteLength, 0);
});

test("only raster images are recognised", async () => {
	const rawImage = sharp({
		create: {
			width: 8,
			height: 8,
			channels: 3,
			background: { r: 40, g: 120, b: 80 },
		},
	});

	const [jpeg, png, webp, avif] = await Promise.all([
		rawImage.clone().jpeg().toBuffer(),
		rawImage.clone().png().toBuffer(),
		rawImage.clone().webp().toBuffer(),
		rawImage.clone().avif().toBuffer(),
	]);

	assert.equal(detectRasterFormat(jpeg), "jpeg");
	assert.equal(detectRasterFormat(png), "png");
	assert.equal(detectRasterFormat(webp), "webp");
	assert.equal(detectRasterFormat(avif), "avif");
	// sharp would decode this one as SVG.
	assert.equal(
		detectRasterFormat(
			Buffer.from(
				'<!--ftypavif--><svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
			),
		),
		null,
	);

	const encoder = new TextEncoder();
	assert.equal(
		detectRasterFormat(
			encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
		),
		null,
	);
	assert.equal(detectRasterFormat(encoder.encode("<html></html>")), null);
	assert.equal(
		detectRasterFormat(encoder.encode("GIF89a\x01\x00\x01\x00\x00\x00\x00;")),
		null,
	);
	assert.equal(detectRasterFormat(new Uint8Array(0)), null);
	assert.equal(detectRasterFormat(new Uint8Array([0xff, 0xd8])), null);
	assert.equal(
		detectRasterFormat(encoder.encode("RIFF\x00\x00\x00\x00WAVE")),
		null,
	);
	assert.equal(
		detectRasterFormat(encoder.encode("\x00\x00\x00\x18ftypheic")),
		null,
	);
});

test("browser writes need a CSRF check unless they authenticate themselves", () => {
	const check = (
		handlerType: "serverFn" | "router",
		method: string,
		pathname: string,
	) =>
		requiresCsrfCheck({
			handlerType,
			pathname,
			request: new Request(`http://fixture.test${pathname}`, { method }),
		});

	assert.equal(check("router", "POST", "/api/uploads/product-image"), true);
	assert.equal(check("router", "POST", "/api/%75ploads/product-image"), true);
	assert.equal(check("router", "POST", "/api/auth/sign-in/email"), false);
	assert.equal(check("router", "POST", "/api/webhooks/resend"), false);
	assert.equal(check("router", "GET", "/app"), false);
	assert.equal(check("serverFn", "GET", "/_serverFn/x"), true);

	assert.equal(check("router", "HEAD", "/app"), false);
	assert.equal(check("router", "OPTIONS", "/api/uploads/product-image"), false);
	assert.equal(check("router", "PUT", "/api/uploads/product-image"), true);
	assert.equal(check("router", "DELETE", "/api/uploads/product-image"), true);
	assert.equal(
		check("router", "POST", "/api/auth/../uploads/product-image"),
		true,
	);
	assert.equal(
		check("router", "POST", "/api/auth/%2e%2e/uploads/product-image"),
		true,
	);
	assert.equal(
		check("router", "POST", "/api/webhooks/../uploads/product-image"),
		true,
	);
});

test("the admin endpoint rejects disguised and oversized files", async (t) => {
	const client = await createPostgresFixture(t);
	await client.exec(`
		INSERT INTO "user" (id, name, email, role) VALUES
			('admin', 'Admin', 'admin@example.test', 'admin'),
			('shopper', 'Shopper', 'shopper@example.test', 'client');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('admin-session', 'admin-token', 'admin', now(), now() + interval '1 day'),
			('shopper-session', 'shopper-token', 'shopper', now(), now() + interval '1 day');
	`);

	const r2EnvKeys = [
		"R2_ACCOUNT_ID",
		"R2_ACCESS_KEY_ID",
		"R2_SECRET_ACCESS_KEY",
		"R2_BUCKET_NAME",
		"R2_PUBLIC_DOMAIN",
	] as const;
	const savedR2Env = new Map<string, string | undefined>();
	for (const key of r2EnvKeys) {
		savedR2Env.set(key, process.env[key]);
	}
	process.env.R2_ACCOUNT_ID = "test-account";
	process.env.R2_ACCESS_KEY_ID = "test-access-key";
	process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
	process.env.R2_BUCKET_NAME = "test-bucket";
	process.env.R2_PUBLIC_DOMAIN = "https://media.example.test";
	t.after(() => {
		for (const [key, value] of savedR2Env) {
			if (value === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = value;
			}
		}
	});

	const sendMock = t.mock.method(S3Client.prototype, "send", async () => ({}));

	const { handleProductImageUpload } = await import(
		"../src/server/product-image-upload.server"
	);

	const validPng = await sharp({
		create: {
			width: 16,
			height: 16,
			channels: 3,
			background: { r: 20, g: 160, b: 90 },
		},
	})
		.png()
		.toBuffer();

	const makeUploadRequest = ({
		token,
		file,
		side = "front",
	}: {
		token?: string;
		file: File;
		side?: string;
	}) => {
		const formData = new FormData();
		formData.append("side", side);
		formData.append("file", file);
		return new Request("http://fixture.test/api/uploads/product-image", {
			method: "POST",
			headers: token ? { Authorization: token } : {},
			body: formData,
		});
	};

	const guestRes = await handleProductImageUpload(
		makeUploadRequest({
			file: new File([validPng], "photo.png", { type: "image/png" }),
		}),
	);
	assert.equal(guestRes.status, 401);

	const shopperRes = await handleProductImageUpload(
		makeUploadRequest({
			token: "shopper-token",
			file: new File([validPng], "photo.png", { type: "image/png" }),
		}),
	);
	assert.equal(shopperRes.status, 403);

	const svgRes = await handleProductImageUpload(
		makeUploadRequest({
			token: "admin-token",
			file: new File(
				['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
				"photo.png",
				{ type: "image/png" },
			),
		}),
	);
	assert.equal(svgRes.status, 415);

	const oversizedRequest = makeStreamingRequest(
		makeChunkedStream(1024, 10).stream,
		{
			Authorization: "admin-token",
			"content-type": "multipart/form-data; boundary=----fixture",
			"content-length": String(17 * 1024 * 1024),
		},
	);
	const oversizedRes = await handleProductImageUpload(oversizedRequest);
	assert.equal(oversizedRes.status, 413);
	assert.equal(oversizedRequest.bodyUsed, false);

	const over15MbPayload = new Uint8Array(15 * 1024 * 1024 + 1);
	over15MbPayload.set(validPng, 0);
	const over15MbRes = await handleProductImageUpload(
		makeUploadRequest({
			token: "admin-token",
			file: new File([over15MbPayload], "huge.png", { type: "image/png" }),
		}),
	);
	assert.equal(over15MbRes.status, 400);
	assert.deepEqual(await over15MbRes.json(), {
		error: "Image file exceeds 15 MB limit",
	});

	assert.equal(sendMock.mock.callCount(), 0);

	const validRes = await handleProductImageUpload(
		makeUploadRequest({
			token: "admin-token",
			file: new File([validPng], "photo.png", { type: "image/png" }),
		}),
	);
	assert.equal(validRes.status, 200);
	const body = (await validRes.json()) as { url: string; thumbhash: string };
	assert.match(
		body.url,
		/^https:\/\/media\.example\.test\/products\/[^/]+\/front-full\.webp$/,
	);
	assert.equal(typeof body.thumbhash, "string");
	assert.ok(body.thumbhash.length > 0);
	assert.equal(sendMock.mock.callCount(), 3);
});
