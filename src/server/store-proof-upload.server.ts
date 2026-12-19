import { randomUUID } from "node:crypto";
import { and, count, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "#/db";
import { storeProofUploads } from "#/db/app-schema";
import { user } from "#/db/auth-schema";
import { auth } from "#/lib/auth";
import {
	MAX_STORE_PROOF_BYTES,
	STORE_PROOF_UPLOADS_PER_HOUR,
} from "#/lib/store-proof";
import {
	deleteStoreProofs,
	encodeStoreProof,
	STORE_PROOF_CACHE_CONTROL,
} from "#/lib/store-proof.server";
import {
	detectRasterFormat,
	readBodyWithLimit,
} from "#/lib/upload-guards.server";
import { getR2PublicBaseUrl, putObjectToR2 } from "#/utils/r2.server";

export async function handleStoreProofUpload(
	request: Request,
): Promise<Response> {
	const session = await auth.api.getSession({
		headers: request.headers,
	});

	if (!session) {
		return Response.json({ error: "Unauthorized" }, { status: 401 });
	}

	const bodyBytes = await readBodyWithLimit(request, MAX_STORE_PROOF_BYTES);
	if (bodyBytes === null) {
		return Response.json(
			{ error: "Image file exceeds 5 MB limit" },
			{ status: 413 },
		);
	}

	if (detectRasterFormat(bodyBytes) === null) {
		return Response.json(
			{ error: "Unsupported image file type" },
			{ status: 415 },
		);
	}

	const key = `store-proofs/${randomUUID()}.webp`;
	const userId = session.user.id;

	const reservation = await db.transaction(async (tx) => {
		await tx
			.select({ id: user.id })
			.from(user)
			.where(eq(user.id, userId))
			.for("update");

		const swept = await tx
			.delete(storeProofUploads)
			.where(
				and(
					eq(storeProofUploads.userId, userId),
					lt(storeProofUploads.createdAt, sql`now() - interval '24 hours'`),
				),
			)
			.returning({
				key: storeProofUploads.key,
				claimedAt: storeProofUploads.claimedAt,
			});

		const unclaimedSweptKeys = swept
			.filter((row) => row.claimedAt === null)
			.map((row) => row.key);

		const [recent] = await tx
			.select({ value: count() })
			.from(storeProofUploads)
			.where(
				and(
					eq(storeProofUploads.userId, userId),
					gte(storeProofUploads.createdAt, sql`now() - interval '1 hour'`),
				),
			);

		if ((recent?.value ?? 0) >= STORE_PROOF_UPLOADS_PER_HOUR) {
			return { allowed: false as const, unclaimedSweptKeys };
		}

		await tx.insert(storeProofUploads).values({
			key,
			userId,
		});

		return { allowed: true as const, unclaimedSweptKeys };
	});

	if (reservation.unclaimedSweptKeys.length > 0) {
		await deleteStoreProofs(reservation.unclaimedSweptKeys);
	}

	if (!reservation.allowed) {
		return Response.json({ error: "Too many uploads" }, { status: 429 });
	}

	let webpBuffer: Buffer;
	try {
		const inputBuffer = Buffer.from(
			bodyBytes.buffer,
			bodyBytes.byteOffset,
			bodyBytes.byteLength,
		);
		webpBuffer = await encodeStoreProof(inputBuffer);
	} catch {
		return Response.json({ error: "Invalid image file" }, { status: 400 });
	}

	try {
		await putObjectToR2({
			key,
			body: webpBuffer,
			contentType: "image/webp",
			cacheControl: STORE_PROOF_CACHE_CONTROL,
		});
	} catch (error) {
		console.error(
			"[api:uploads:store-proof] Failed to store proof image:",
			error instanceof Error ? error.message : String(error),
		);
		return Response.json(
			{ error: "Failed to store proof image" },
			{ status: 500 },
		);
	}

	return Response.json(
		{ url: `${getR2PublicBaseUrl()}/${key}` },
		{ status: 201 },
	);
}
