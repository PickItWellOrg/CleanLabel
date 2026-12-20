import { readBodyWithLimit } from "#/lib/upload-guards.server";

const MAX_SVIX_BODY_BYTES = 256 * 1024;
const utf8Decoder = new TextDecoder("utf-8", { ignoreBOM: true });

export interface SvixRequestData {
	payload: string;
	headers: {
		id: string;
		timestamp: string;
		signature: string;
	};
}

export async function readSvixRequest(
	request: Request,
): Promise<Response | SvixRequestData> {
	const id = request.headers.get("svix-id");
	const timestamp = request.headers.get("svix-timestamp");
	const signature = request.headers.get("svix-signature");

	if (!id || !timestamp || !signature) {
		return new Response("Missing signature headers", { status: 400 });
	}

	const bytes = await readBodyWithLimit(request, MAX_SVIX_BODY_BYTES);
	if (bytes === null) {
		return new Response("Payload too large", { status: 413 });
	}

	return {
		payload: utf8Decoder.decode(bytes),
		headers: {
			id,
			timestamp,
			signature,
		},
	};
}
