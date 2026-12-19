import assert from "node:assert/strict";
import { test } from "node:test";
import {
	DeleteObjectsCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import {
	MAX_PENDING_PER_PRODUCT,
	MAX_PENDING_PER_USER,
	MAX_STORE_PROOF_BYTES,
	OTHER_STORE_NAME_MAX,
	STORE_PROOF_UPLOADS_PER_HOUR,
} from "../src/lib/store-proof";
import {
	createPostgresFixture,
	createPostgresRequest,
} from "./fixtures/postgres";

const R2_ENV_KEYS = [
	"R2_ACCOUNT_ID",
	"R2_ACCESS_KEY_ID",
	"R2_SECRET_ACCESS_KEY",
	"R2_BUCKET_NAME",
	"R2_PUBLIC_DOMAIN",
] as const;

function stubR2Env(t: test.TestContext) {
	const saved = new Map<string, string | undefined>();
	for (const key of R2_ENV_KEYS) {
		saved.set(key, process.env[key]);
	}
	process.env.R2_ACCOUNT_ID = "test-account";
	process.env.R2_ACCESS_KEY_ID = "test-access-key";
	process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
	process.env.R2_BUCKET_NAME = "test-bucket";
	process.env.R2_PUBLIC_DOMAIN = "https://media.example.test";
	t.after(() => {
		for (const [key, value] of saved) {
			if (value === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = value;
			}
		}
	});
}

async function seedUsers(
	client: Awaited<ReturnType<typeof createPostgresFixture>>,
) {
	await client.exec(`
		INSERT INTO "user" (id, name, email, role) VALUES
			('shopper', 'Shopper', 'shopper@example.test', 'client'),
			('other', 'Other Shopper', 'other@example.test', 'client'),
			('burst', 'Burst Shopper', 'burst@example.test', 'client');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('shopper-session', 'shopper-token', 'shopper', now(), now() + interval '1 day'),
			('other-session', 'other-token', 'other', now(), now() + interval '1 day'),
			('burst-session', 'burst-token', 'burst', now(), now() + interval '1 day');
	`);
}

function makeUploadRequest({
	token,
	body,
	contentType = "image/jpeg",
	contentLength,
}: {
	token?: string;
	body: BodyInit;
	contentType?: string;
	contentLength?: number;
}): Request {
	const headers: Record<string, string> = {
		"content-type": contentType,
	};
	if (token) {
		headers.Authorization = token;
	}
	if (contentLength !== undefined) {
		headers["content-length"] = String(contentLength);
	}
	return new Request("http://fixture.test/api/uploads/store-proof", {
		method: "POST",
		headers,
		body,
	});
}

async function makeValidJpeg(
	width = 64,
	height = 64,
	withExif = false,
): Promise<Buffer> {
	let pipeline = sharp({
		create: {
			width,
			height,
			channels: 3,
			background: { r: 60, g: 140, b: 90 },
		},
	}).jpeg({ quality: 85 });

	if (withExif) {
		pipeline = pipeline.withExif({
			IFD0: {
				Make: "FixtureCam",
				Model: "PrivateGPSModel",
			},
		});
	}

	return pipeline.toBuffer();
}

test("a proof photo is re-encoded and stored privately", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedUsers(client);

	const putInputs: Array<PutObjectCommand["input"]> = [];
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof PutObjectCommand) {
			putInputs.push(command.input);
		}
		return {};
	});

	const { handleStoreProofUpload } = await import(
		"../src/server/store-proof-upload.server"
	);
	const { storeProofKeyFromUrl } = await import("../src/lib/store-proof.server");

	const jpegWithExif = await makeValidJpeg(2400, 1200, true);
	const inputMeta = await sharp(jpegWithExif).metadata();
	assert.ok(inputMeta.exif, "fixture jpeg should carry exif before upload");

	const response = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			body: new Uint8Array(jpegWithExif),
		}),
	);

	assert.equal(response.status, 201);
	const { url } = (await response.json()) as { url: string };
	assert.match(
		url,
		/^https:\/\/media\.example\.test\/store-proofs\/[0-9a-f-]{36}\.webp$/,
	);

	assert.equal(putInputs.length, 1);
	const put = putInputs[0];
	assert.equal(put.ContentType, "image/webp");
	assert.equal(put.CacheControl, "private, max-age=3600");
	assert.equal(put.Key, storeProofKeyFromUrl(url));

	assert.ok(put.Body instanceof Uint8Array || Buffer.isBuffer(put.Body));
	const storedMeta = await sharp(Buffer.from(put.Body)).metadata();
	assert.equal(storedMeta.format, "webp");
	assert.ok(
		Math.max(storedMeta.width ?? 0, storedMeta.height ?? 0) <= 1600,
		`expected longest edge <= 1600, got ${storedMeta.width}x${storedMeta.height}`,
	);
	assert.equal(storedMeta.exif, undefined);

	// storeProofKeyFromUrl rejects other hosts, *.r2.dev, non-proof prefixes and query strings
	assert.equal(
		storeProofKeyFromUrl(
			"https://pub-123456.r2.dev/store-proofs/11111111-1111-4111-8111-111111111111.webp",
		),
		null,
	);
	assert.equal(
		storeProofKeyFromUrl(
			"https://media.example.test/products/11111111-1111-4111-8111-111111111111/front-full.webp",
		),
		null,
	);
	assert.equal(
		storeProofKeyFromUrl(`${url}?v=1`),
		null,
	);
});

test("uploads are refused before they reach R2", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedUsers(client);

	let r2PutCalls = 0;
	let failNextPut = false;
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof PutObjectCommand) {
			r2PutCalls += 1;
			if (failNextPut) {
				failNextPut = false;
				throw new Error("R2 unavailable");
			}
		}
		return {};
	});

	const { handleStoreProofUpload } = await import(
		"../src/server/store-proof-upload.server"
	);

	const validJpeg = await makeValidJpeg(32, 32);

	// Guest 401
	const guestRes = await handleStoreProofUpload(
		makeUploadRequest({ body: new Uint8Array(validJpeg) }),
	);
	assert.equal(guestRes.status, 401);

	// 6 MB 413
	const sixMb = new Uint8Array(MAX_STORE_PROOF_BYTES + 1024 * 1024);
	sixMb.set(validJpeg, 0);
	const oversizedRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			body: sixMb,
		}),
	);
	assert.equal(oversizedRes.status, 413);

	// SVG 415
	const svgRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
		}),
	);
	assert.equal(svgRes.status, 415);

	// HTML 415
	const htmlRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			body: "<!doctype html><html><body>hi</body></html>",
		}),
	);
	assert.equal(htmlRes.status, 415);

	// Truncated JPEG 400 (still consumes a reservation, never hits R2)
	const truncatedJpeg = validJpeg.subarray(0, 24);
	const truncatedRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			body: new Uint8Array(truncatedJpeg),
		}),
	);
	assert.equal(truncatedRes.status, 400);

	// Image exceeding 40M input pixel limit returns 400 (and never hits R2)
	const tooManyPixelsPng = await sharp({
		create: {
			width: 7000,
			height: 6000,
			channels: 3,
			background: { r: 255, g: 255, b: 255 },
		},
	})
		.png({ compressionLevel: 9 })
		.toBuffer();
	assert.ok(tooManyPixelsPng.byteLength < MAX_STORE_PROOF_BYTES);
	const pixelLimitRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			contentType: "image/png",
			body: new Uint8Array(tooManyPixelsPng),
		}),
	);
	assert.equal(pixelLimitRes.status, 400);

	assert.equal(r2PutCalls, 0);

	const { rows: shopperRows } = await client.query<{ key: string }>(
		"SELECT key FROM store_proof_uploads WHERE user_id = 'shopper'",
	);
	assert.equal(
		shopperRows.length,
		2,
		"failed encodes must still count as reservations",
	);

	// R2 write failure returns 500 and logs without user details
	const loggedArgs: unknown[][] = [];
	const origConsoleError = console.error;
	console.error = (...args: unknown[]) => {
		loggedArgs.push(args);
	};
	try {
		failNextPut = true;
		const r2ErrorRes = await handleStoreProofUpload(
			makeUploadRequest({
				token: "shopper-token",
				body: new Uint8Array(validJpeg),
			}),
		);
		assert.equal(r2ErrorRes.status, 500);
	} finally {
		console.error = origConsoleError;
	}
	const combinedLog = loggedArgs.flat().map(String).join(" ");
	assert.doesNotMatch(combinedLog, /shopper@example\.test|shopper-token|shopper/);

	// 11 concurrent uploads within an hour: 10 succeed, 11th returns 429
	r2PutCalls = 0;
	const concurrentResponses = await Promise.all(
		Array.from({ length: STORE_PROOF_UPLOADS_PER_HOUR + 1 }, () =>
			handleStoreProofUpload(
				makeUploadRequest({
					token: "burst-token",
					body: new Uint8Array(validJpeg),
				}),
			),
		),
	);
	const statuses = concurrentResponses.map((r) => r.status).sort();
	assert.equal(
		statuses.filter((s) => s === 201).length,
		STORE_PROOF_UPLOADS_PER_HOUR,
	);
	assert.equal(statuses.filter((s) => s === 429).length, 1);
	assert.equal(r2PutCalls, STORE_PROOF_UPLOADS_PER_HOUR);

	// Sequential upload after hitting the 1-hour cap also returns 429
	const sequentialOverLimitRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "burst-token",
			body: new Uint8Array(validJpeg),
		}),
	);
	assert.equal(sequentialOverLimitRes.status, 429);

	// Once an upload ages past 1 hour, a new upload is allowed again
	await client.exec(`
		UPDATE store_proof_uploads
		SET created_at = now() - interval '61 minutes'
		WHERE key = (
			SELECT key FROM store_proof_uploads
			WHERE user_id = 'burst'
			LIMIT 1
		)
	`);
	const afterWindowRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "burst-token",
			body: new Uint8Array(validJpeg),
		}),
	);
	assert.equal(afterWindowRes.status, 201);

	// Another user is unaffected
	const otherRes = await handleStoreProofUpload(
		makeUploadRequest({
			token: "other-token",
			body: new Uint8Array(validJpeg),
		}),
	);
	assert.equal(otherRes.status, 201);
});

test("a proof can be used once, by its uploader", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedUsers(client);

	await client.exec(`
		INSERT INTO products (id, name, brand, score, status) VALUES
			('approved', 'Approved Product', 'Fixture', 'gold', 'approved');
		INSERT INTO stores (id, name) VALUES
			('store-1', 'Kaufland'),
			('store-2', 'Lidl');
	`);

	t.mock.method(S3Client.prototype, "send", async () => ({}));

	const { handleStoreProofUpload } = await import(
		"../src/server/store-proof-upload.server"
	);
	const { submitProductStore } = await import(
		"../src/server/store-submission-functions"
	);

	const validJpeg = await makeValidJpeg(32, 32);
	const uploadFor = async (token: string) => {
		const res = await handleStoreProofUpload(
			makeUploadRequest({ token, body: new Uint8Array(validJpeg) }),
		);
		assert.equal(res.status, 201);
		return ((await res.json()) as { url: string }).url;
	};

	const shopper = createPostgresRequest("shopper-token");

	// Own url: { status: "created" }, stored otherStoreName is trimmed
	const ownUrl = await uploadFor("shopper-token");
	const created = await shopper.run(() =>
		submitProductStore({
			data: {
				productId: "approved",
				otherStoreName: "  Local Bio Market  ",
				proofImageUrl: ownUrl,
			},
		}),
	);
	assert.deepEqual(created, { status: "created" });

	const { rows: storedRows } = await client.query<{
		other_store_name: string | null;
		store_id: string | null;
	}>(
		"SELECT other_store_name, store_id FROM product_store_submissions WHERE proof_image_url = $1",
		[ownUrl],
	);
	assert.deepEqual(storedRows, [
		{ other_store_name: "Local Bio Market", store_id: null },
	]);

	// Same url again for another store rejects
	await assert.rejects(
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-1",
					proofImageUrl: ownUrl,
				},
			}),
		),
		/^Error: Proof photo not found$/,
	);

	// Another user's url rejects
	const otherUsersUrl = await uploadFor("other-token");
	await assert.rejects(
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-1",
					proofImageUrl: otherUsersUrl,
				},
			}),
		),
		/^Error: Proof photo not found$/,
	);

	// products/ url rejects
	await assert.rejects(
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-1",
					proofImageUrl:
						"https://media.example.test/products/11111111-1111-4111-8111-111111111111/front-full.webp",
				},
			}),
		),
		/^Error: Proof photo not found$/,
	);

	// data: url rejects
	await assert.rejects(
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-1",
					proofImageUrl: "data:image/webp;base64,UklGRh4AAABXRUJQ",
				},
			}),
		),
		/^Error: Proof photo not found$/,
	);

	// Unknown store-proofs/ url rejects
	await assert.rejects(
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-1",
					proofImageUrl:
						"https://media.example.test/store-proofs/00000000-0000-4000-8000-000000000000.webp",
				},
			}),
		),
		/^Error: Proof photo not found$/,
	);

	// Same url submitted twice concurrently creates exactly one row
	const raceUrl = await uploadFor("shopper-token");
	const raceResults = await Promise.allSettled([
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-1",
					otherStoreName: "Should Be Ignored",
					proofImageUrl: raceUrl,
				},
			}),
		),
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "approved",
					storeId: "store-2",
					proofImageUrl: raceUrl,
				},
			}),
		),
	]);

	assert.equal(
		raceResults.filter((r) => r.status === "fulfilled").length,
		1,
	);
	assert.equal(
		raceResults.filter((r) => r.status === "rejected").length,
		1,
	);

	const { rows: raceRows } = await client.query<{
		store_id: string | null;
		other_store_name: string | null;
	}>(
		"SELECT store_id, other_store_name FROM product_store_submissions WHERE proof_image_url = $1",
		[raceUrl],
	);
	assert.equal(raceRows.length, 1);
	assert.equal(raceRows[0].other_store_name, null);
});

test("submissions are validated and capped", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedUsers(client);

	await client.exec(`
		INSERT INTO stores (id, name) VALUES
			('store-1', 'Kaufland'),
			('store-2', 'Lidl'),
			('store-3', 'Carrefour'),
			('store-4', 'Auchan');
	`);
	for (let i = 1; i <= 8; i += 1) {
		await client.query(
			"INSERT INTO products (id, name, brand, score, status) VALUES ($1, $2, 'Fixture', 'gold', 'approved')",
			[`prod-${i}`, `Product ${i}`],
		);
	}

	const { submitProductStore } = await import(
		"../src/server/store-submission-functions"
	);

	const seedProof = async (userId: string) => {
		const key = `store-proofs/${crypto.randomUUID()}.webp`;
		await client.query(
			"INSERT INTO store_proof_uploads (key, user_id) VALUES ($1, $2)",
			[key, userId],
		);
		return {
			key,
			url: `https://media.example.test/${key}`,
		};
	};

	const shopper = createPostgresRequest("shopper-token");
	const other = createPostgresRequest("other-token");

	// 121-character otherStoreName rejects, plus productId/storeId/proofImageUrl length caps
	const proofForInvalid = await seedProof("shopper");
	await assert.rejects(() =>
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					otherStoreName: "a".repeat(OTHER_STORE_NAME_MAX + 1),
					proofImageUrl: proofForInvalid.url,
				},
			}),
		),
	);
	await assert.rejects(() =>
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "p".repeat(101),
					otherStoreName: "Mega",
					proofImageUrl: proofForInvalid.url,
				},
			}),
		),
	);
	await assert.rejects(() =>
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "s".repeat(101),
					proofImageUrl: proofForInvalid.url,
				},
			}),
		),
	);
	await assert.rejects(() =>
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					otherStoreName: "Mega",
					proofImageUrl: `https://media.example.test/${"x".repeat(500)}`,
				},
			}),
		),
	);

	// Unknown storeId rejects with exact message
	await assert.rejects(
		shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "does-not-exist",
					proofImageUrl: proofForInvalid.url,
				},
			}),
		),
		/^Error: A valid store must be selected or created$/,
	);

	// Historical approved/rejected submissions do not trigger already_pending or caps
	await client.query(
		`INSERT INTO product_store_submissions (id, product_id, store_id, proof_image_url, submitted_by_id, status) VALUES
			('hist-approved', 'prod-1', 'store-1', 'https://media.example.test/store-proofs/11111111-1111-4111-8111-111111111111.webp', 'shopper', 'approved'),
			('hist-rejected', 'prod-1', 'store-1', 'https://media.example.test/store-proofs/22222222-2222-4222-8222-222222222222.webp', 'shopper', 'rejected')`,
	);

	// Same storeId again -> "already_pending", photo stays unclaimed
	const p1 = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "store-1",
					proofImageUrl: p1.url,
				},
			}),
		),
		{ status: "created" },
	);

	const p1Dup = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "store-1",
					proofImageUrl: p1Dup.url,
				},
			}),
		),
		{ status: "already_pending" },
	);
	const { rows: p1DupCheck } = await client.query<{ claimed_at: Date | null }>(
		"SELECT claimed_at FROM store_proof_uploads WHERE key = $1",
		[p1Dup.key],
	);
	assert.equal(p1DupCheck[0]?.claimed_at, null);

	// " Mega " then "mega" -> "already_pending", photo stays unclaimed
	const pMega = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					otherStoreName: " Mega ",
					proofImageUrl: pMega.url,
				},
			}),
		),
		{ status: "created" },
	);

	const pMegaDup = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					otherStoreName: "mega",
					proofImageUrl: pMegaDup.url,
				},
			}),
		),
		{ status: "already_pending" },
	);
	const { rows: pMegaDupCheck } = await client.query<{
		claimed_at: Date | null;
	}>("SELECT claimed_at FROM store_proof_uploads WHERE key = $1", [
		pMegaDup.key,
	]);
	assert.equal(pMegaDupCheck[0]?.claimed_at, null);

	// Another user is not blocked by shopper's pending submission
	const pOther = await seedProof("other");
	assert.deepEqual(
		await other.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "store-1",
					proofImageUrl: pOther.url,
				},
			}),
		),
		{ status: "created" },
	);

	// 3rd pending for prod-1 succeeds; 4th returns "limit_reached" and stays unclaimed
	assert.equal(MAX_PENDING_PER_PRODUCT, 3);
	const p3 = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "store-2",
					proofImageUrl: p3.url,
				},
			}),
		),
		{ status: "created" },
	);

	const p4 = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-1",
					storeId: "store-3",
					proofImageUrl: p4.url,
				},
			}),
		),
		{ status: "limit_reached" },
	);
	const { rows: p4Check } = await client.query<{ claimed_at: Date | null }>(
		"SELECT claimed_at FROM store_proof_uploads WHERE key = $1",
		[p4.key],
	);
	assert.equal(p4Check[0]?.claimed_at, null);

	// Reach MAX_PENDING_PER_USER (20) across products; 21st returns "limit_reached"
	// Shopper currently has 3 pending (all on prod-1). Add 17 more across prod-2..prod-7.
	let pendingCount = 3;
	const storeIds = ["store-1", "store-2", "store-3"];
	for (let prodIndex = 2; prodIndex <= 7 && pendingCount < MAX_PENDING_PER_USER; prodIndex += 1) {
		for (const storeId of storeIds) {
			if (pendingCount >= MAX_PENDING_PER_USER) break;
			const proof = await seedProof("shopper");
			const res = await shopper.run(() =>
				submitProductStore({
					data: {
						productId: `prod-${prodIndex}`,
						storeId,
						proofImageUrl: proof.url,
					},
				}),
			);
			assert.deepEqual(res, { status: "created" });
			pendingCount += 1;
		}
	}
	assert.equal(pendingCount, MAX_PENDING_PER_USER);

	const p21 = await seedProof("shopper");
	assert.deepEqual(
		await shopper.run(() =>
			submitProductStore({
				data: {
					productId: "prod-8",
					storeId: "store-1",
					proofImageUrl: p21.url,
				},
			}),
		),
		{ status: "limit_reached" },
	);
	const { rows: p21Check } = await client.query<{ claimed_at: Date | null }>(
		"SELECT claimed_at FROM store_proof_uploads WHERE key = $1",
		[p21.key],
	);
	assert.equal(p21Check[0]?.claimed_at, null);
});

test("abandoned uploads are swept", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedUsers(client);

	const deletedKeys: string[] = [];
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof DeleteObjectsCommand) {
			for (const obj of command.input.Delete?.Objects ?? []) {
				if (obj.Key) deletedKeys.push(obj.Key);
			}
		}
		return {};
	});

	const oldUnclaimedKey = `store-proofs/${crypto.randomUUID()}.webp`;
	const oldClaimedKey = `store-proofs/${crypto.randomUUID()}.webp`;
	const recentUnclaimedKey = `store-proofs/${crypto.randomUUID()}.webp`;
	const otherOldUnclaimedKey = `store-proofs/${crypto.randomUUID()}.webp`;

	await client.query(
		`INSERT INTO store_proof_uploads (key, user_id, created_at, claimed_at) VALUES
			($1, 'shopper', now() - interval '25 hours', NULL),
			($2, 'shopper', now() - interval '25 hours', now() - interval '24 hours'),
			($3, 'shopper', now() - interval '2 hours', NULL),
			($4, 'other', now() - interval '25 hours', NULL)`,
		[oldUnclaimedKey, oldClaimedKey, recentUnclaimedKey, otherOldUnclaimedKey],
	);

	const { handleStoreProofUpload } = await import(
		"../src/server/store-proof-upload.server"
	);
	const { deleteStoreProofs } = await import("../src/lib/store-proof.server");

	const validJpeg = await makeValidJpeg(32, 32);
	const response = await handleStoreProofUpload(
		makeUploadRequest({
			token: "shopper-token",
			body: new Uint8Array(validJpeg),
		}),
	);
	assert.equal(response.status, 201);

	assert.deepEqual(deletedKeys, [oldUnclaimedKey]);

	const { rows: remainingRows } = await client.query<{
		key: string;
		user_id: string;
	}>("SELECT key, user_id FROM store_proof_uploads");
	const remainingKeys = new Set(remainingRows.map((r) => r.key));
	assert.equal(remainingKeys.has(oldUnclaimedKey), false);
	assert.equal(remainingKeys.has(oldClaimedKey), false);
	assert.equal(remainingKeys.has(recentUnclaimedKey), true);
	assert.equal(remainingKeys.has(otherOldUnclaimedKey), true);

	// deleteStoreProofs logs failures and never throws
	t.mock.method(S3Client.prototype, "send", async () => {
		throw new Error("R2 delete failed");
	});
	const origConsoleError = console.error;
	let loggedError = false;
	console.error = () => {
		loggedError = true;
	};
	try {
		await assert.doesNotReject(() => deleteStoreProofs([oldUnclaimedKey]));
	} finally {
		console.error = origConsoleError;
	}
	assert.equal(loggedError, true);
});
