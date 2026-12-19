import sharp from "sharp";
import { deleteObjectsFromR2, getR2PublicBaseUrl } from "#/utils/r2.server";

export const STORE_PROOF_CACHE_CONTROL = "private, max-age=3600";

const STORE_PROOF_MAX_EDGE = 1600;
const MAX_INPUT_PIXELS = 40_000_000;
const STORE_PROOF_KEY_RE =
	/^store-proofs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

export function storeProofKeyFromUrl(url: string): string | null {
	const prefix = `${getR2PublicBaseUrl()}/`;
	if (!url.startsWith(prefix)) {
		return null;
	}
	const key = url.slice(prefix.length);
	if (!STORE_PROOF_KEY_RE.test(key)) {
		return null;
	}
	return key;
}

export async function encodeStoreProof(inputBuffer: Buffer): Promise<Buffer> {
	return sharp(inputBuffer, {
		animated: false,
		limitInputPixels: MAX_INPUT_PIXELS,
	})
		.rotate()
		.resize({
			width: STORE_PROOF_MAX_EDGE,
			height: STORE_PROOF_MAX_EDGE,
			fit: "inside",
			withoutEnlargement: true,
		})
		.webp({ quality: 82, effort: 4 })
		.toBuffer();
}

export async function deleteStoreProofs(keys: string[]): Promise<void> {
	const proofKeys = Array.from(
		new Set(keys.filter((key) => STORE_PROOF_KEY_RE.test(key))),
	);
	if (proofKeys.length === 0) return;

	try {
		await deleteObjectsFromR2(proofKeys);
	} catch (error) {
		console.error("[store-proof] Failed to delete R2 objects:", error);
	}
}
