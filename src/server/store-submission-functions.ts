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
import {
	MAX_PENDING_PER_PRODUCT,
	MAX_PENDING_PER_USER,
	OTHER_STORE_NAME_MAX,
} from "#/lib/store-proof";
import { storeProofKeyFromUrl } from "#/lib/store-proof.server";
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

		const submissions = await db.query.productStoreSubmissions.findMany({
			where: whereCondition,
			orderBy: [desc(productStoreSubmissions.createdAt)],
			with: {
				product: true,
				store: true,
				submittedBy: true,
				reviewedBy: true,
			},
		});

		return submissions;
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
	newStoreName: z.string().optional(),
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

		const submission = await db.query.productStoreSubmissions.findFirst({
			where: eq(productStoreSubmissions.id, data.submissionId),
		});

		if (!submission) {
			throw new Error("Submission not found");
		}

		let assignedStoreId = data.storeId || submission.storeId;

		// If a new store name is given (or submission was "Other" and admin confirmed creating it)
		if (!assignedStoreId && (data.newStoreName || submission.otherStoreName)) {
			const storeName = data.newStoreName || submission.otherStoreName;
			const [newStore] = await db
				.insert(stores)
				.values({
					name: storeName!.trim(),
				})
				.returning();
			assignedStoreId = newStore.id;
		}

		if (!assignedStoreId) {
			throw new Error("A valid store must be selected or created");
		}

		// Link product to store (if not already linked)
		await db
			.insert(productStores)
			.values({
				productId: submission.productId,
				storeId: assignedStoreId,
			})
			.onConflictDoNothing();

		// Update submission status
		await db
			.update(productStoreSubmissions)
			.set({
				status: "approved",
				storeId: assignedStoreId,
				reviewedAt: new Date(),
				reviewedById: session.user.id,
			})
			.where(eq(productStoreSubmissions.id, data.submissionId));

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

		await db
			.update(productStoreSubmissions)
			.set({
				status: "rejected",
				reviewedAt: new Date(),
				reviewedById: session.user.id,
			})
			.where(eq(productStoreSubmissions.id, data.submissionId));

		return { success: true };
	});
