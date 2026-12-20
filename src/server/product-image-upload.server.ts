import { auth } from "#/lib/auth";
import type { ProductImageSide } from "#/lib/product-image";
import { uploadProcessedProductImage } from "#/lib/product-image.server";
import {
	detectRasterFormat,
	readBodyWithLimit,
} from "#/lib/upload-guards.server";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_BODY_BYTES = 16 * 1024 * 1024;

export async function handleProductImageUpload(
	request: Request,
): Promise<Response> {
	// Bypass cookie cache for privileged admin uploads so role revocation is immediate.
	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableCookieCache: true },
	});

	if (!session) {
		return Response.json({ error: "Unauthorized" }, { status: 401 });
	}

	if (session.user.role !== "admin") {
		return Response.json({ error: "Forbidden" }, { status: 403 });
	}

	const bodyBytes = await readBodyWithLimit(request, MAX_BODY_BYTES);
	if (bodyBytes === null) {
		return Response.json(
			{ error: "Request body exceeds 16 MB limit" },
			{ status: 413 },
		);
	}

	const contentType = request.headers.get("content-type");
	let formData: FormData;
	try {
		formData = await new Response(bodyBytes, {
			headers: contentType ? { "content-type": contentType } : undefined,
		}).formData();
	} catch {
		return Response.json(
			{ error: "Expected multipart form data" },
			{ status: 400 },
		);
	}

	const sideValue = formData.get("side");
	if (sideValue !== "front" && sideValue !== "back") {
		return Response.json(
			{ error: "Invalid image side; expected 'front' or 'back'" },
			{ status: 400 },
		);
	}
	const side: ProductImageSide = sideValue;

	const fileValue = formData.get("file");
	if (!(fileValue instanceof File) || fileValue.size <= 0) {
		return Response.json({ error: "Image file is required" }, { status: 400 });
	}

	if (fileValue.size > MAX_UPLOAD_BYTES) {
		return Response.json(
			{ error: "Image file exceeds 15 MB limit" },
			{ status: 400 },
		);
	}

	const fileBytes = new Uint8Array(await fileValue.arrayBuffer());
	if (detectRasterFormat(fileBytes) === null) {
		return Response.json(
			{ error: "Unsupported image file type" },
			{ status: 415 },
		);
	}

	try {
		const buffer = Buffer.from(
			fileBytes.buffer,
			fileBytes.byteOffset,
			fileBytes.byteLength,
		);
		const result = await uploadProcessedProductImage({
			buffer,
			side,
		});

		return Response.json(
			{
				url: result.url,
				thumbhash: result.thumbhash,
			},
			{ status: 200 },
		);
	} catch (error) {
		console.error("[api:uploads:product-image] Upload failed:", error);
		return Response.json(
			{ error: "Failed to process and upload image" },
			{ status: 500 },
		);
	}
}
