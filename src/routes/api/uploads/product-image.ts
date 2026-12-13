import { createFileRoute } from "@tanstack/react-router";
import { auth } from "#/lib/auth";
import type { ProductImageSide } from "#/lib/product-image";
import { uploadProcessedProductImage } from "#/lib/product-image.server";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const IMAGE_EXTENSION_RE = /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i;

function isValidImageFile(file: File): boolean {
	if (file.type.startsWith("image/")) {
		return true;
	}
	if (file.type === "" || file.type === "application/octet-stream") {
		return IMAGE_EXTENSION_RE.test(file.name);
	}
	return false;
}

export const Route = createFileRoute("/api/uploads/product-image")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const session = await auth.api.getSession({
					headers: request.headers,
				});

				if (!session) {
					return Response.json({ error: "Unauthorized" }, { status: 401 });
				}

				if (session.user.role !== "admin") {
					return Response.json({ error: "Forbidden" }, { status: 403 });
				}

				let formData: FormData;
				try {
					formData = await request.formData();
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
					return Response.json(
						{ error: "Image file is required" },
						{ status: 400 },
					);
				}

				if (fileValue.size > MAX_UPLOAD_BYTES) {
					return Response.json(
						{ error: "Image file exceeds 15 MB limit" },
						{ status: 400 },
					);
				}

				if (!isValidImageFile(fileValue)) {
					return Response.json(
						{ error: "Unsupported image file type" },
						{ status: 400 },
					);
				}

				try {
					const buffer = Buffer.from(await fileValue.arrayBuffer());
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
			},
		},
	},
});
