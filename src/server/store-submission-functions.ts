import { createServerFn } from "@tanstack/react-start";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import {
	productStoreSubmissions,
	productStores,
	products,
	storeProofUploads,
	stores,
} from "#/db/app-schema";
import { user } from "#/db/auth-schema";
import { invalidateCatalogCache } from "#/lib/server-cache.server";
import {
	MAX_PENDING_PER_PRODUCT,
	MAX_PENDING_PER_USER,
	OTHER_STORE_NAME_MAX,
} from "#/lib/store-proof";
import {
	deleteStoreProofs,
	storeProofKeyFromUrl,
} from "#/lib/store-proof.server";
import { adminMiddleware, authMiddleware } from "./auth-functions";
import { approvedProduct } from "./product-visibility.server";

const submitProductStoreSchema = z
	.object({
		productId: z.string().min(1, "Product ID is required").max(100),
		storeId: z.string().max(100).optional(),
		otherStoreName: z.string().max(OTHER_STORE_NAME_MAX).optional(),
		proofImageUrl: z.string().min(1, "Proof photo is required").max(500),
	})
	.refine(
		(data) =>
			(data.storeId && data.storeId.trim().length > 0) ||
			(data.otherStoreName && data.otherStoreName.trim().length > 0),
		{
			message: "Please choose a store or enter the store name",
			path: ["storeId"],
		},
	);

export type SubmitProductStoreResult = {
	status: "created" | "already_pending" | "limit_reached";
};

export const submitProductStore = createServerFn({
	method: "POST",
})
	.middleware([authMiddleware])
	.validator((data: z.infer<typeof submitProductStoreSchema>) =>
		submitProductStoreSchema.parse(data),
	)
	.handler(async ({ data, context }): Promise<SubmitProductStoreResult> => {
		const userId = context.session.user.id;
		const normalizedStoreId = data.storeId?.trim() || null;
		const normalizedOtherStoreName = normalizedStoreId
			? null
			: data.otherStoreName?.trim() || null;

		return db.transaction(async (tx) => {
			await tx
				.select({ id: user.id })
				.from(user)
				.where(eq(user.id, userId))
				.for("update");

			const [product] = await tx
				.select({ id: products.id })
				.from(products)
				.where(approvedProduct(data.productId))
				.limit(1);

			if (!product) {
				throw new Error("Product not found");
			}

			if (normalizedStoreId) {
				const [store] = await tx
					.select({ id: stores.id })
					.from(stores)
					.where(eq(stores.id, normalizedStoreId))
					.limit(1);

				if (!store) {
					throw new Error("A valid store must be selected or created");
				}
			}

			const duplicateCondition = normalizedStoreId
				? eq(productStoreSubmissions.storeId, normalizedStoreId)
				: and(
						isNull(productStoreSubmissions.storeId),
						sql`lower(btrim(${productStoreSubmissions.otherStoreName})) = lower(${normalizedOtherStoreName})`,
					);

			const [existingPending] = await tx
				.select({ id: productStoreSubmissions.id })
				.from(productStoreSubmissions)
				.where(
					and(
						eq(productStoreSubmissions.submittedById, userId),
						eq(productStoreSubmissions.productId, data.productId),
						eq(productStoreSubmissions.status, "pending_review"),
						duplicateCondition,
					),
				)
				.limit(1);

			if (existingPending) {
				return { status: "already_pending" };
			}

			const [pendingForProduct] = await tx
				.select({ value: count() })
				.from(productStoreSubmissions)
				.where(
					and(
						eq(productStoreSubmissions.submittedById, userId),
						eq(productStoreSubmissions.productId, data.productId),
						eq(productStoreSubmissions.status, "pending_review"),
					),
				);

			if ((pendingForProduct?.value ?? 0) >= MAX_PENDING_PER_PRODUCT) {
				return { status: "limit_reached" };
			}

			const [pendingOverall] = await tx
				.select({ value: count() })
				.from(productStoreSubmissions)
				.where(
					and(
						eq(productStoreSubmissions.submittedById, userId),
						eq(productStoreSubmissions.status, "pending_review"),
					),
				);

			if ((pendingOverall?.value ?? 0) >= MAX_PENDING_PER_USER) {
				return { status: "limit_reached" };
			}

			const proofKey = storeProofKeyFromUrl(data.proofImageUrl);
			if (!proofKey) {
				throw new Error("Proof photo not found");
			}

			const [claimed] = await tx
				.update(storeProofUploads)
				.set({ claimedAt: sql`now()` })
				.where(
					and(
						eq(storeProofUploads.key, proofKey),
						eq(storeProofUploads.userId, userId),
						isNull(storeProofUploads.claimedAt),
					),
				)
				.returning({ key: storeProofUploads.key });

			if (!claimed) {
				throw new Error("Proof photo not found");
			}

			await tx.insert(productStoreSubmissions).values({
				productId: data.productId,
				storeId: normalizedStoreId,
				otherStoreName: normalizedOtherStoreName,
				proofImageUrl: data.proofImageUrl,
				submittedById: userId,
				status: "pending_review",
			});

			return { status: "created" };
		});
	});

const getStoreSubmissionsSchema = z.object({
	status: z
		.enum(["pending_review", "approved", "rejected", "all"])
		.default("pending_review"),
	pageIndex: z.number().int().min(0).max(10_000).default(0),
	pageSize: z.number().int().min(1).max(50).default(20),
});

export const getStoreSubmissions = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof getStoreSubmissionsSchema>) =>
		getStoreSubmissionsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const whereCondition =
			data.status === "all"
				? undefined
				: eq(productStoreSubmissions.status, data.status);

		const [submissions, countResult] = await Promise.all([
			db.query.productStoreSubmissions.findMany({
				where: whereCondition,
				orderBy: [
					desc(productStoreSubmissions.createdAt),
					desc(productStoreSubmissions.id),
				],
				limit: data.pageSize,
				offset: data.pageIndex * data.pageSize,
				with: {
					product: {
						columns: {
							id: true,
							name: true,
							brand: true,
							imageFrontUrl: true,
						},
					},
					store: true,
					submittedBy: {
						columns: {
							name: true,
							email: true,
						},
					},
				},
			}),
			db
				.select({ value: count() })
				.from(productStoreSubmissions)
				.where(whereCondition),
		]);

		return {
			data: submissions,
			rowCount: countResult[0]?.value ?? 0,
		};
	});

export const getPendingStoreSubmissionsCount = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.handler(async () => {
		const [result] = await db
			.select({ value: count() })
			.from(productStoreSubmissions)
			.where(eq(productStoreSubmissions.status, "pending_review"));

		return { count: result?.value ?? 0 };
	});

const approveStoreSubmissionSchema = z.object({
	submissionId: z.string(),
	storeId: z.string().optional(),
	newStoreName: z.string().max(OTHER_STORE_NAME_MAX).optional(),
});

export const approveStoreSubmission = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof approveStoreSubmissionSchema>) =>
		approveStoreSubmissionSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		const proofKeyToDelete = await db.transaction(async (tx) => {
			const [submission] = await tx
				.select()
				.from(productStoreSubmissions)
				.where(eq(productStoreSubmissions.id, data.submissionId))
				.for("update");

			if (!submission) {
				throw new Error("Submission not found");
			}

			if (submission.status !== "pending_review") {
				throw new Error("Submission already reviewed");
			}

			let assignedStoreId = data.storeId?.trim() || submission.storeId;

			if (assignedStoreId) {
				const [existingStore] = await tx
					.select({ id: stores.id })
					.from(stores)
					.where(eq(stores.id, assignedStoreId))
					.limit(1);

				if (!existingStore) {
					throw new Error("A valid store must be selected or created");
				}
			} else {
				const rawStoreName =
					data.newStoreName !== undefined
						? data.newStoreName
						: submission.otherStoreName;
				const trimmedStoreName = rawStoreName?.trim();

				if (!trimmedStoreName) {
					throw new Error("A valid store must be selected or created");
				}

				const [newStore] = await tx
					.insert(stores)
					.values({
						name: trimmedStoreName,
					})
					.returning({ id: stores.id });
				assignedStoreId = newStore.id;
			}

			await tx
				.insert(productStores)
				.values({
					productId: submission.productId,
					storeId: assignedStoreId,
				})
				.onConflictDoNothing();

			const proofKey = submission.proofImageUrl
				? storeProofKeyFromUrl(submission.proofImageUrl)
				: null;

			await tx
				.update(productStoreSubmissions)
				.set({
					status: "approved",
					storeId: assignedStoreId,
					reviewedAt: new Date(),
					reviewedById: session.user.id,
					...(proofKey ? { proofImageUrl: null } : {}),
				})
				.where(eq(productStoreSubmissions.id, data.submissionId));

			return proofKey;
		});

		if (proofKeyToDelete) {
			await deleteStoreProofs([proofKeyToDelete]);
		}

		invalidateCatalogCache();
		return { success: true };
	});

const rejectStoreSubmissionSchema = z.object({
	submissionId: z.string(),
});

export const rejectStoreSubmission = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof rejectStoreSubmissionSchema>) =>
		rejectStoreSubmissionSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		const proofKeyToDelete = await db.transaction(async (tx) => {
			const [submission] = await tx
				.select()
				.from(productStoreSubmissions)
				.where(eq(productStoreSubmissions.id, data.submissionId))
				.for("update");

			if (!submission) {
				throw new Error("Submission not found");
			}

			if (submission.status !== "pending_review") {
				throw new Error("Submission already reviewed");
			}

			const proofKey = submission.proofImageUrl
				? storeProofKeyFromUrl(submission.proofImageUrl)
				: null;

			await tx
				.update(productStoreSubmissions)
				.set({
					status: "rejected",
					reviewedAt: new Date(),
					reviewedById: session.user.id,
					...(proofKey ? { proofImageUrl: null } : {}),
				})
				.where(eq(productStoreSubmissions.id, data.submissionId));

			return proofKey;
		});

		if (proofKeyToDelete) {
			await deleteStoreProofs([proofKeyToDelete]);
		}

		return { success: true };
	});
