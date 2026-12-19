import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createPostgresFixture,
	createPostgresRequest,
} from "./fixtures/postgres";

test("unapproved products and submitter details stay hidden from public endpoints", async (t) => {
	const client = await createPostgresFixture(t);
	await client.exec(`
		INSERT INTO "user" (id, name, email, role) VALUES
			('admin', 'Admin', 'admin@example.test', 'admin'),
			('shopper', 'Shopper', 'shopper@example.test', 'client');
		INSERT INTO "session" (id, token, user_id, updated_at, expires_at) VALUES
			('admin-session', 'admin-token', 'admin', now(), now() + interval '1 day'),
			('shopper-session', 'shopper-token', 'shopper', now(), now() + interval '1 day');
		INSERT INTO categories (id, name, parent_id) VALUES
			('snacks', 'Snacks', null);
		INSERT INTO products (id, name, brand, score, status, submitted_by_id) VALUES
			('approved', 'Approved Product', 'Fixture', 'gold', 'approved', 'admin'),
			('pending', 'Pending Product', 'Fixture', 'silver', 'pending_review', 'admin'),
			('rejected', 'Rejected Product', 'Fixture', 'bronze', 'rejected', 'admin');
		INSERT INTO product_categories (product_id, category_id) VALUES
			('approved', 'snacks'),
			('pending', 'snacks'),
			('rejected', 'snacks');
	`);

	const { getProductAlternatives, getProductDetailsById } = await import(
		"../src/server/product-functions"
	);
	const { getUserFavoriteProducts, toggleFavoriteProduct } = await import(
		"../src/server/profile-functions"
	);
	const { submitProductStore } = await import(
		"../src/server/store-submission-functions"
	);
	const { submitProductErrorReport } = await import(
		"../src/server/error-report-functions"
	);

	const shopper = createPostgresRequest("shopper-token");
	const admin = createPostgresRequest("admin-token");

	await t.test("product details expose only the submitter's name", async () => {
		const details = await getProductDetailsById({ data: "approved" });
		assert.ok(details);
		assert.deepEqual(details.submittedBy, { name: "Admin" });
		assert.equal("submittedById" in details, false);
		assert.doesNotMatch(JSON.stringify(details), /admin@example\.test/);

		const guest = createPostgresRequest();
		const guestDetails = await guest.run(() =>
			getProductDetailsById({ data: "approved" }),
		);
		assert.ok(guestDetails);
		assert.equal(guest.state.responseHeaders.has("cache-control"), false);
	});

	await t.test(
		"unapproved products look missing to guests and shoppers",
		async () => {
			for (const id of ["pending", "rejected", "missing"]) {
				const guestDetails = createPostgresRequest();
				const shopperDetails = createPostgresRequest("shopper-token");
				const guestAlternatives = createPostgresRequest();
				const shopperAlternatives = createPostgresRequest("shopper-token");

				assert.equal(
					await guestDetails.run(() => getProductDetailsById({ data: id })),
					null,
				);
				assert.equal(
					await shopperDetails.run(() => getProductDetailsById({ data: id })),
					null,
				);
				assert.deepEqual(
					await guestAlternatives.run(() =>
						getProductAlternatives({ data: id }),
					),
					[],
				);
				assert.deepEqual(
					await shopperAlternatives.run(() =>
						getProductAlternatives({ data: id }),
					),
					[],
				);

				assert.equal(
					guestDetails.state.responseHeaders.get("cache-control"),
					"private, no-store",
				);
				assert.equal(
					shopperDetails.state.responseHeaders.get("cache-control"),
					"private, no-store",
				);
				assert.equal(
					guestAlternatives.state.responseHeaders.get("cache-control"),
					"private, no-store",
				);
				assert.equal(
					shopperAlternatives.state.responseHeaders.get("cache-control"),
					"private, no-store",
				);
			}
		},
	);

	await t.test(
		"an admin can preview a pending product without HTTP caching",
		async () => {
			const adminDetails = createPostgresRequest("admin-token");
			const preview = await adminDetails.run(() =>
				getProductDetailsById({ data: "pending" }),
			);
			assert.ok(preview);
			assert.equal(preview.id, "pending");
			assert.deepEqual(preview.submittedBy, { name: "Admin" });
			assert.equal("submittedById" in preview, false);
			assert.equal(
				adminDetails.state.responseHeaders.get("cache-control"),
				"private, no-store",
			);

			const adminRejected = createPostgresRequest("admin-token");
			const rejectedPreview = await adminRejected.run(() =>
				getProductDetailsById({ data: "rejected" }),
			);
			assert.ok(rejectedPreview);
			assert.equal(rejectedPreview.id, "rejected");
			assert.equal(
				adminRejected.state.responseHeaders.get("cache-control"),
				"private, no-store",
			);

			const adminAlternatives = createPostgresRequest("admin-token");
			const alternatives = await adminAlternatives.run(() =>
				getProductAlternatives({ data: "pending" }),
			);
			assert.deepEqual(
				alternatives.map((alt) => alt.id),
				["approved"],
			);
			assert.equal(
				adminAlternatives.state.responseHeaders.get("cache-control"),
				"private, no-store",
			);

			const adminMissing = createPostgresRequest("admin-token");
			assert.equal(
				await adminMissing.run(() =>
					getProductDetailsById({ data: "missing" }),
				),
				null,
			);
		},
	);

	await t.test(
		"shoppers cannot favorite, submit or report an unapproved product",
		async () => {
			for (const actor of [shopper, admin]) {
				for (const id of ["pending", "rejected", "missing"]) {
					await assert.rejects(
						actor.run(() => toggleFavoriteProduct({ data: { productId: id } })),
						/^Error: Product not found$/,
					);
					await assert.rejects(
						actor.run(() =>
							submitProductStore({
								data: {
									productId: id,
									otherStoreName: "Mega",
									proofImageUrl: "https://example.test/proof.jpg",
								},
							}),
						),
						/^Error: Product not found$/,
					);
					await assert.rejects(
						actor.run(() =>
							submitProductErrorReport({
								data: {
									productId: id,
									details: "Wrong barcode",
								},
							}),
						),
						/^Error: Product not found$/,
					);
				}
			}

			const savedR2PublicDomain = process.env.R2_PUBLIC_DOMAIN;
			process.env.R2_PUBLIC_DOMAIN = "https://media.example.test";
			t.after(() => {
				if (savedR2PublicDomain === undefined) {
					delete process.env.R2_PUBLIC_DOMAIN;
				} else {
					process.env.R2_PUBLIC_DOMAIN = savedR2PublicDomain;
				}
			});
			const proofKey = `store-proofs/${crypto.randomUUID()}.webp`;
			await client.query(
				"INSERT INTO store_proof_uploads (key, user_id) VALUES ($1, 'shopper')",
				[proofKey],
			);

			const submission = await shopper.run(() =>
				submitProductStore({
					data: {
						productId: "approved",
						otherStoreName: "Mega",
						proofImageUrl: `https://media.example.test/${proofKey}`,
					},
				}),
			);
			assert.deepEqual(submission, { status: "created" });

			const report = await shopper.run(() =>
				submitProductErrorReport({
					data: {
						productId: "approved",
						details: "Wrong barcode",
					},
				}),
			);
			assert.equal(report.status, "created");
		},
	);

	await t.test(
		"a favorite that became unapproved is hidden but can still be removed",
		async () => {
			await client.exec(`
				INSERT INTO user_favorite_products (user_id, product_id) VALUES
					('shopper', 'rejected');
			`);
			assert.deepEqual(
				await shopper.run(() => getUserFavoriteProducts()),
				[],
			);

			const { rows } = await client.query<{ product_id: string }>(
				"SELECT product_id FROM user_favorite_products WHERE user_id = 'shopper' AND product_id = 'rejected'",
			);
			assert.deepEqual(rows, [{ product_id: "rejected" }]);

			assert.deepEqual(
				await shopper.run(() =>
					toggleFavoriteProduct({ data: { productId: "rejected" } }),
				),
				{ status: "removed" },
			);

			await assert.rejects(
				shopper.run(() =>
					toggleFavoriteProduct({ data: { productId: "rejected" } }),
				),
				/^Error: Product not found$/,
			);
		},
	);

	await t.test("overlapping favorite toggles never throw", async () => {
		const toggle = () =>
			shopper.run(() =>
				toggleFavoriteProduct({ data: { productId: "approved" } }),
			);

		await Promise.all([toggle(), toggle()]);
		assert.deepEqual(
			(await shopper.run(() => getUserFavoriteProducts())).map((p) => p.id),
			["approved"],
		);

		await Promise.all([toggle(), toggle()]);
	});
});
