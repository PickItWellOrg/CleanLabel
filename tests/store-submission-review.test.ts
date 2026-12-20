import assert from "node:assert/strict";
import { test } from "node:test";
import { DeleteObjectsCommand, S3Client } from "@aws-sdk/client-s3";
import { OTHER_STORE_NAME_MAX } from "../src/lib/store-proof";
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

async function seedBase(
	client: Awaited<ReturnType<typeof createPostgresFixture>>,
) {
	await client.exec(`
		INSERT INTO "user" (id, name, email, role) VALUES
			('admin', 'Admin User', 'admin@example.test', 'admin'),
			('shopper', 'Shopper', 'shopper@example.test', 'client');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('admin-session', 'admin-token', 'admin', now(), now() + interval '1 day'),
			('shopper-session', 'shopper-token', 'shopper', now(), now() + interval '1 day');
		INSERT INTO products (id, name, brand, score, status, image_front_url) VALUES
			('prod-1', 'Oat Milk', 'Fixture Brand', 'gold', 'approved', 'https://media.example.test/products/prod-1/front-full.webp'),
			('prod-2', 'Granola', 'Fixture Brand', 'silver', 'approved', NULL);
		INSERT INTO stores (id, name) VALUES
			('store-1', 'Kaufland'),
			('store-2', 'Lidl');
	`);
}

function makeProofUrl() {
	const key = `store-proofs/${crypto.randomUUID()}.webp`;
	return {
		key,
		url: `https://media.example.test/${key}`,
	};
}

test("the review list is paged, newest first", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedBase(client);

	const baseTime = Date.parse("2026-01-01T00:00:00.000Z");
	const expectedIds: string[] = [];
	for (let i = 1; i <= 25; i += 1) {
		const id = `sub-${String(i).padStart(2, "0")}`;
		// Make the last two share the same timestamp to verify id-desc tie-breaking.
		const offsetMinutes = i === 25 ? 24 : i;
		const createdAt = new Date(baseTime + offsetMinutes * 60_000).toISOString();
		const { url } = makeProofUrl();
		await client.query(
			`INSERT INTO product_store_submissions
				(id, product_id, store_id, proof_image_url, submitted_by_id, status, created_at)
			VALUES ($1, 'prod-1', 'store-1', $2, 'shopper', 'pending_review', $3)`,
			[id, url, createdAt],
		);
		expectedIds.push(id);
	}
	expectedIds.reverse();

	// Also seed non-pending rows to confirm status filtering and rowCount.
	const approvedProof = makeProofUrl();
	await client.query(
		`INSERT INTO product_store_submissions
			(id, product_id, store_id, proof_image_url, submitted_by_id, status, reviewed_by_id, reviewed_at)
		VALUES ('sub-approved', 'prod-1', 'store-1', $1, 'shopper', 'approved', 'admin', now())`,
		[approvedProof.url],
	);

	const { getStoreSubmissions } = await import(
		"../src/server/store-submission-functions"
	);
	const admin = createPostgresRequest("admin-token");

	const page0 = await admin.run(() =>
		getStoreSubmissions({
			data: { status: "pending_review", pageIndex: 0, pageSize: 20 },
		}),
	);
	assert.equal(page0.rowCount, 25);
	assert.equal(page0.data.length, 20);
	assert.deepEqual(
		page0.data.map((r) => r.id),
		expectedIds.slice(0, 20),
	);

	const row = page0.data[0];
	assert.deepEqual(Object.keys(row.submittedBy).sort(), ["email", "name"]);
	assert.equal("reviewedBy" in row, false);
	assert.deepEqual(Object.keys(row.product).sort(), [
		"brand",
		"id",
		"imageFrontUrl",
		"name",
	]);

	const page1 = await admin.run(() =>
		getStoreSubmissions({
			data: { status: "pending_review", pageIndex: 1, pageSize: 20 },
		}),
	);
	assert.equal(page1.rowCount, 25);
	assert.equal(page1.data.length, 5);
	assert.deepEqual(
		page1.data.map((r) => r.id),
		expectedIds.slice(20),
	);

	await assert.rejects(() =>
		admin.run(() =>
			getStoreSubmissions({
				data: { status: "pending_review", pageIndex: 0, pageSize: 51 },
			}),
		),
	);
	await assert.rejects(() =>
		admin.run(() =>
			getStoreSubmissions({
				data: { status: "pending_review", pageIndex: 0, pageSize: 0 },
			}),
		),
	);
	await assert.rejects(() =>
		admin.run(() =>
			getStoreSubmissions({
				data: { status: "pending_review", pageIndex: -1, pageSize: 20 },
			}),
		),
	);
	await assert.rejects(() =>
		admin.run(() =>
			getStoreSubmissions({
				data: { status: "pending_review", pageIndex: 10_001, pageSize: 20 },
			}),
		),
	);
});

test("reviewing removes the photo", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedBase(client);

	const deleteBatches: string[][] = [];
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof DeleteObjectsCommand) {
			deleteBatches.push(
				(command.input.Delete?.Objects ?? [])
					.map((o) => o.Key)
					.filter((k): k is string => Boolean(k)),
			);
		}
		return {};
	});

	const approveProof = makeProofUrl();
	const rejectProof = makeProofUrl();
	await client.query(
		`INSERT INTO product_store_submissions
			(id, product_id, store_id, proof_image_url, submitted_by_id, status)
		VALUES
			('sub-approve', 'prod-1', 'store-1', $1, 'shopper', 'pending_review'),
			('sub-reject', 'prod-2', 'store-2', $2, 'shopper', 'pending_review')`,
		[approveProof.url, rejectProof.url],
	);

	const { approveStoreSubmission, rejectStoreSubmission } = await import(
		"../src/server/store-submission-functions"
	);
	const admin = createPostgresRequest("admin-token");

	const approveRes = await admin.run(() =>
		approveStoreSubmission({ data: { submissionId: "sub-approve" } }),
	);
	assert.deepEqual(approveRes, { success: true });
	assert.deepEqual(deleteBatches, [[approveProof.key]]);

	const { rows: approvedRows } = await client.query<{
		status: string;
		proof_image_url: string | null;
		reviewed_by_id: string | null;
		reviewed_at: Date | null;
	}>(
		"SELECT status, proof_image_url, reviewed_by_id, reviewed_at FROM product_store_submissions WHERE id = 'sub-approve'",
	);
	assert.equal(approvedRows[0]?.status, "approved");
	assert.equal(approvedRows[0]?.proof_image_url, null);
	assert.equal(approvedRows[0]?.reviewed_by_id, "admin");
	assert.ok(approvedRows[0]?.reviewed_at);

	const { rows: links } = await client.query<{
		product_id: string;
		store_id: string;
	}>(
		"SELECT product_id, store_id FROM product_stores WHERE product_id = 'prod-1' AND store_id = 'store-1'",
	);
	assert.equal(links.length, 1);

	const rejectRes = await admin.run(() =>
		rejectStoreSubmission({ data: { submissionId: "sub-reject" } }),
	);
	assert.deepEqual(rejectRes, { success: true });
	assert.deepEqual(deleteBatches, [[approveProof.key], [rejectProof.key]]);

	const { rows: rejectedRows } = await client.query<{
		status: string;
		proof_image_url: string | null;
		reviewed_by_id: string | null;
		reviewed_at: Date | null;
	}>(
		"SELECT status, proof_image_url, reviewed_by_id, reviewed_at FROM product_store_submissions WHERE id = 'sub-reject'",
	);
	assert.equal(rejectedRows[0]?.status, "rejected");
	assert.equal(rejectedRows[0]?.proof_image_url, null);
	assert.equal(rejectedRows[0]?.reviewed_by_id, "admin");
	assert.ok(rejectedRows[0]?.reviewed_at);
});

test("a legacy or forged proof url never deletes a product image", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedBase(client);

	let deleteCalls = 0;
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof DeleteObjectsCommand) {
			deleteCalls += 1;
		}
		return {};
	});

	const legacyUrl = `https://media.example.test/products/${crypto.randomUUID()}-front.jpg`;
	const forgedUrl = `https://media.example.test/products/${crypto.randomUUID()}/front-full.webp`;

	await client.query(
		`INSERT INTO product_store_submissions
			(id, product_id, store_id, proof_image_url, submitted_by_id, status)
		VALUES
			('sub-legacy', 'prod-1', 'store-1', $1, 'shopper', 'pending_review'),
			('sub-forged', 'prod-2', 'store-2', $2, 'shopper', 'pending_review')`,
		[legacyUrl, forgedUrl],
	);

	const { approveStoreSubmission, rejectStoreSubmission } = await import(
		"../src/server/store-submission-functions"
	);
	const admin = createPostgresRequest("admin-token");

	assert.deepEqual(
		await admin.run(() =>
			approveStoreSubmission({ data: { submissionId: "sub-legacy" } }),
		),
		{ success: true },
	);
	assert.deepEqual(
		await admin.run(() =>
			rejectStoreSubmission({ data: { submissionId: "sub-forged" } }),
		),
		{ success: true },
	);

	assert.equal(deleteCalls, 0);

	const { rows } = await client.query<{
		id: string;
		status: string;
		proof_image_url: string | null;
	}>(
		"SELECT id, status, proof_image_url FROM product_store_submissions ORDER BY id",
	);
	assert.deepEqual(rows, [
		{ id: "sub-forged", status: "rejected", proof_image_url: forgedUrl },
		{ id: "sub-legacy", status: "approved", proof_image_url: legacyUrl },
	]);
});

test("a submission is reviewed once", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedBase(client);

	const deletedKeys: string[] = [];
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof DeleteObjectsCommand) {
			for (const obj of command.input.Delete?.Objects ?? []) {
				if (obj.Key) deletedKeys.push(obj.Key);
			}
		}
		return {};
	});

	const proof1 = makeProofUrl();
	const proof2 = makeProofUrl();
	const proofRace = makeProofUrl();

	await client.query(
		`INSERT INTO product_store_submissions
			(id, product_id, store_id, other_store_name, proof_image_url, submitted_by_id, status)
		VALUES
			('sub-1', 'prod-1', 'store-1', NULL, $1, 'shopper', 'pending_review'),
			('sub-2', 'prod-1', 'store-2', NULL, $2, 'shopper', 'pending_review'),
			('sub-race', 'prod-2', NULL, 'Corner Bio', $3, 'shopper', 'pending_review')`,
		[proof1.url, proof2.url, proofRace.url],
	);

	const { approveStoreSubmission, rejectStoreSubmission } = await import(
		"../src/server/store-submission-functions"
	);
	const admin = createPostgresRequest("admin-token");

	await admin.run(() =>
		approveStoreSubmission({ data: { submissionId: "sub-1" } }),
	);
	await assert.rejects(
		admin.run(() =>
			approveStoreSubmission({ data: { submissionId: "sub-1" } }),
		),
		/^Error: Submission already reviewed$/,
	);
	await assert.rejects(
		admin.run(() => rejectStoreSubmission({ data: { submissionId: "sub-1" } })),
		/^Error: Submission already reviewed$/,
	);

	await admin.run(() =>
		rejectStoreSubmission({ data: { submissionId: "sub-2" } }),
	);
	await assert.rejects(
		admin.run(() =>
			approveStoreSubmission({ data: { submissionId: "sub-2" } }),
		),
		/^Error: Submission already reviewed$/,
	);

	// Two concurrent approvals with a new store name create one store
	const raceResults = await Promise.allSettled([
		admin.run(() =>
			approveStoreSubmission({
				data: { submissionId: "sub-race", newStoreName: "Corner Bio" },
			}),
		),
		admin.run(() =>
			approveStoreSubmission({
				data: { submissionId: "sub-race", newStoreName: "Corner Bio" },
			}),
		),
	]);

	const fulfilled = raceResults.filter((r) => r.status === "fulfilled");
	const rejected = raceResults.filter((r) => r.status === "rejected");
	assert.equal(fulfilled.length, 1);
	assert.equal(rejected.length, 1);
	assert.match(String(rejected[0].reason), /^Error: Submission already reviewed$/);

	const { rows: createdStores } = await client.query<{ id: string }>(
		"SELECT id FROM stores WHERE name = 'Corner Bio'",
	);
	assert.equal(createdStores.length, 1);
	assert.equal(
		deletedKeys.filter((k) => k === proofRace.key).length,
		1,
	);

	// Unknown submission id
	await assert.rejects(
		admin.run(() =>
			approveStoreSubmission({ data: { submissionId: "missing-id" } }),
		),
		/^Error: Submission not found$/,
	);
	await assert.rejects(
		admin.run(() =>
			rejectStoreSubmission({ data: { submissionId: "missing-id" } }),
		),
		/^Error: Submission not found$/,
	);
});

test("approval needs a real store", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedBase(client);

	let deleteCalls = 0;
	t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
		if (command instanceof DeleteObjectsCommand) {
			deleteCalls += 1;
		}
		return {};
	});

	const proofUnknown = makeProofUrl();
	const proofBlank = makeProofUrl();

	await client.query(
		`INSERT INTO product_store_submissions
			(id, product_id, store_id, other_store_name, proof_image_url, submitted_by_id, status)
		VALUES
			('sub-unknown', 'prod-1', NULL, 'Local Shop', $1, 'shopper', 'pending_review'),
			('sub-blank', 'prod-2', NULL, NULL, $2, 'shopper', 'pending_review')`,
		[proofUnknown.url, proofBlank.url],
	);

	const { approveStoreSubmission } = await import(
		"../src/server/store-submission-functions"
	);
	const admin = createPostgresRequest("admin-token");

	await assert.rejects(
		admin.run(() =>
			approveStoreSubmission({
				data: { submissionId: "sub-unknown", storeId: "does-not-exist" },
			}),
		),
		/^Error: A valid store must be selected or created$/,
	);

	await assert.rejects(
		admin.run(() =>
			approveStoreSubmission({
				data: { submissionId: "sub-blank", newStoreName: "   " },
			}),
		),
		/^Error: A valid store must be selected or created$/,
	);

	await assert.rejects(() =>
		admin.run(() =>
			approveStoreSubmission({
				data: {
					submissionId: "sub-blank",
					newStoreName: "a".repeat(OTHER_STORE_NAME_MAX + 1),
				},
			}),
		),
	);

	assert.equal(deleteCalls, 0);

	const { rows } = await client.query<{
		id: string;
		status: string;
		proof_image_url: string | null;
	}>(
		"SELECT id, status, proof_image_url FROM product_store_submissions ORDER BY id",
	);
	assert.deepEqual(rows, [
		{ id: "sub-blank", status: "pending_review", proof_image_url: proofBlank.url },
		{
			id: "sub-unknown",
			status: "pending_review",
			proof_image_url: proofUnknown.url,
		},
	]);
});

test("a failed R2 delete does not undo the review", async (t) => {
	const client = await createPostgresFixture(t);
	stubR2Env(t);
	await seedBase(client);

	t.mock.method(S3Client.prototype, "send", async () => {
		throw new Error("R2 delete failed");
	});

	const proof = makeProofUrl();
	await client.query(
		`INSERT INTO product_store_submissions
			(id, product_id, store_id, proof_image_url, submitted_by_id, status)
		VALUES ('sub-fail-r2', 'prod-1', 'store-1', $1, 'shopper', 'pending_review')`,
		[proof.url],
	);

	const { approveStoreSubmission } = await import(
		"../src/server/store-submission-functions"
	);
	const admin = createPostgresRequest("admin-token");

	const origConsoleError = console.error;
	let loggedError = false;
	console.error = () => {
		loggedError = true;
	};
	try {
		const res = await admin.run(() =>
			approveStoreSubmission({ data: { submissionId: "sub-fail-r2" } }),
		);
		assert.deepEqual(res, { success: true });
	} finally {
		console.error = origConsoleError;
	}

	assert.equal(loggedError, true);

	const { rows } = await client.query<{
		status: string;
		proof_image_url: string | null;
	}>(
		"SELECT status, proof_image_url FROM product_store_submissions WHERE id = 'sub-fail-r2'",
	);
	assert.deepEqual(rows, [{ status: "approved", proof_image_url: null }]);
});
