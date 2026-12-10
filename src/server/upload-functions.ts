import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generatePresignedUploadUrl } from "#/utils/r2.server";
import { authMiddleware } from "./auth-functions";

const ALLOWED_IMAGE_MIME_TYPES = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/avif": "avif",
} as const;

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const getUploadUrlsSchema = z.object({
	fileType: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
	type: z.enum(["front", "back"]),
	fileSize: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});

export const getProductUploadUrls = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((data: z.infer<typeof getUploadUrlsSchema>) =>
		getUploadUrlsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const fileExtension = ALLOWED_IMAGE_MIME_TYPES[data.fileType];
		const uniqueKey = `products/${crypto.randomUUID()}-${data.type}.${fileExtension}`;

		return await generatePresignedUploadUrl(
			uniqueKey,
			data.fileType,
			data.fileSize,
		);
	});
