import { createFileRoute } from "@tanstack/react-router";
import { handleProductImageUpload } from "#/server/product-image-upload.server";

export const Route = createFileRoute("/api/uploads/product-image")({
	server: {
		handlers: {
			POST: ({ request }) => handleProductImageUpload(request),
		},
	},
});
