import { createFileRoute } from "@tanstack/react-router";
import { handleStoreProofUpload } from "#/server/store-proof-upload.server";

export const Route = createFileRoute("/api/uploads/store-proof")({
	server: {
		handlers: {
			POST: ({ request }) => handleStoreProofUpload(request),
		},
	},
});
