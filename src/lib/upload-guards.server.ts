export type RasterImageFormat = "jpeg" | "png" | "webp" | "avif";

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50] as const;
const AVIF_SIGNATURE = [
	0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66,
] as const;

function matchesBytes(
	bytes: Uint8Array,
	offset: number,
	signature: readonly number[],
): boolean {
	if (bytes.length < offset + signature.length) return false;
	for (let i = 0; i < signature.length; i += 1) {
		if (bytes[offset + i] !== signature[i]) return false;
	}
	return true;
}

function parseDeclaredContentLength(headerValue: string | null): number | null {
	if (headerValue === null) return null;
	const trimmed = headerValue.trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const parsed = Number(trimmed);
	return Number.isNaN(parsed) ? null : parsed;
}

export async function readBodyWithLimit(
	request: Request,
	maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
	if (maxBytes < 0) return null;

	const declaredLength = parseDeclaredContentLength(
		request.headers.get("content-length"),
	);
	if (declaredLength !== null && declaredLength > maxBytes) {
		return null;
	}

	if (!request.body) {
		return new Uint8Array(0);
	}

	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let totalBytes = 0;

	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			if (!value || value.byteLength === 0) continue;

			totalBytes += value.byteLength;
			if (totalBytes > maxBytes) {
				await reader.cancel();
				return null;
			}

			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}

	const result = new Uint8Array(totalBytes);
	let offset = 0;
	for (const chunk of chunks) {
		result.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return result;
}

export function detectRasterFormat(
	bytes: Uint8Array,
): RasterImageFormat | null {
	if (matchesBytes(bytes, 0, JPEG_SIGNATURE)) {
		return "jpeg";
	}
	if (matchesBytes(bytes, 0, PNG_SIGNATURE)) {
		return "png";
	}
	if (
		matchesBytes(bytes, 0, RIFF_SIGNATURE) &&
		matchesBytes(bytes, 8, WEBP_SIGNATURE)
	) {
		return "webp";
	}
	// The first four bytes are the box size, always far below 64 KB. Without this
	// check, "<!--ftypavif--><svg ...>" passes as AVIF and sharp renders the SVG.
	if (
		matchesBytes(bytes, 0, [0, 0]) &&
		matchesBytes(bytes, 4, AVIF_SIGNATURE)
	) {
		return "avif";
	}
	return null;
}
