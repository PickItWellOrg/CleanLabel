import { thumbHashToDataURL } from "thumbhash";

export const PRODUCT_IMAGE_VARIANTS = {
	thumb: 480,
	display: 960,
	full: 2048,
} as const;

export type ProductImageVariant = keyof typeof PRODUCT_IMAGE_VARIANTS;
export type ProductImageSide = "front" | "back";

const CANONICAL_PRODUCT_IMAGE_RE =
	/^(.*\/products\/[A-Za-z0-9_-]+\/(?:front|back)-)(thumb|display|full)(\.webp(?:\?.*)?)$/i;

const MAX_THUMBHASH_CACHE_ENTRIES = 500;
const thumbhashDataUrlCache = new Map<string, string>();

export function isCanonicalProductImageUrl(
	url: string | null | undefined,
): boolean {
	if (!url) return false;
	return CANONICAL_PRODUCT_IMAGE_RE.test(url);
}

export function getProductImageVariantUrl(
	url: string,
	variant: ProductImageVariant,
): string {
	const match = CANONICAL_PRODUCT_IMAGE_RE.exec(url);
	if (!match) return url;
	return `${match[1]}${variant}${match[3]}`;
}

export function getProductImageSrcSet(
	url: string,
	variants: readonly ProductImageVariant[] = ["thumb", "display"],
): string | undefined {
	if (!isCanonicalProductImageUrl(url) || variants.length === 0) {
		return undefined;
	}

	return variants
		.map(
			(variant) =>
				`${getProductImageVariantUrl(url, variant)} ${PRODUCT_IMAGE_VARIANTS[variant]}w`,
		)
		.join(", ");
}

function decodeBase64ToBytes(base64: string): Uint8Array {
	if (typeof globalThis.atob === "function") {
		const binary = globalThis.atob(base64);
		const bytes = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i += 1) {
			bytes[i] = binary.charCodeAt(i);
		}
		return bytes;
	}
	return new Uint8Array(Buffer.from(base64, "base64"));
}

export function decodeThumbhashToDataUrl(
	base64: string | null | undefined,
): string | null {
	if (!base64) return null;
	const normalized = base64.trim();
	if (!normalized) return null;

	const cached = thumbhashDataUrlCache.get(normalized);
	if (cached) return cached;

	try {
		const bytes = decodeBase64ToBytes(normalized);
		if (bytes.length < 5) return null;
		const dataUrl = thumbHashToDataURL(bytes);

		if (thumbhashDataUrlCache.size >= MAX_THUMBHASH_CACHE_ENTRIES) {
			const oldestKey = thumbhashDataUrlCache.keys().next().value;
			if (oldestKey !== undefined) {
				thumbhashDataUrlCache.delete(oldestKey);
			}
		}
		thumbhashDataUrlCache.set(normalized, dataUrl);
		return dataUrl;
	} catch {
		return null;
	}
}
