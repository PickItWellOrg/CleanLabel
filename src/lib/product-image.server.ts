import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { rgbaToThumbHash } from "thumbhash";
import {
	PRODUCT_IMAGE_VARIANTS,
	type ProductImageSide,
} from "#/lib/product-image";
import {
	deleteObjectsFromR2,
	getR2PublicBaseUrl,
	IMMUTABLE_CACHE_CONTROL,
	putObjectToR2,
} from "#/utils/r2.server";

const MAX_INPUT_PIXELS = 40_000_000;
const CANONICAL_KEY_RE =
	/^(products\/[A-Za-z0-9_-]+\/(?:front|back)-)(thumb|display|full)\.webp$/i;
const LEGACY_KEY_RE =
	/^products\/[A-Za-z0-9_-]+-(?:front|back)\.[A-Za-z0-9]+$/i;

export interface ProcessedProductImage {
	variants: {
		thumb: Buffer;
		display: Buffer;
		full: Buffer;
	};
	thumbhash: string;
}

export async function processProductImageBuffer(
	inputBuffer: Buffer,
): Promise<ProcessedProductImage> {
	// Auto-apply EXIF orientation and strip EXIF/GPS metadata by default
	const base = sharp(inputBuffer, {
		animated: false,
		limitInputPixels: MAX_INPUT_PIXELS,
	}).rotate();

	const [thumb, display, full, thumbRaw] = await Promise.all([
		base
			.clone()
			.resize({
				width: PRODUCT_IMAGE_VARIANTS.thumb,
				height: PRODUCT_IMAGE_VARIANTS.thumb,
				fit: "inside",
				withoutEnlargement: true,
			})
			.webp({ quality: 80, effort: 4 })
			.toBuffer(),
		base
			.clone()
			.resize({
				width: PRODUCT_IMAGE_VARIANTS.display,
				height: PRODUCT_IMAGE_VARIANTS.display,
				fit: "inside",
				withoutEnlargement: true,
			})
			.webp({ quality: 82, effort: 4 })
			.toBuffer(),
		base
			.clone()
			.resize({
				width: PRODUCT_IMAGE_VARIANTS.full,
				height: PRODUCT_IMAGE_VARIANTS.full,
				fit: "inside",
				withoutEnlargement: true,
			})
			.webp({ quality: 85, effort: 4 })
			.toBuffer(),
		base
			.clone()
			.resize({
				width: 100,
				height: 100,
				fit: "inside",
				withoutEnlargement: true,
			})
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true }),
	]);

	const hashBytes = rgbaToThumbHash(
		thumbRaw.info.width,
		thumbRaw.info.height,
		thumbRaw.data,
	);
	const thumbhash = Buffer.from(hashBytes).toString("base64");

	return {
		variants: {
			thumb,
			display,
			full,
		},
		thumbhash,
	};
}

export async function uploadProcessedProductImage({
	buffer,
	side,
	assetId,
}: {
	buffer: Buffer;
	side: ProductImageSide;
	assetId?: string;
}) {
	const id = assetId ?? randomUUID();
	const { variants, thumbhash } = await processProductImageBuffer(buffer);

	const keys = {
		thumb: `products/${id}/${side}-thumb.webp`,
		display: `products/${id}/${side}-display.webp`,
		full: `products/${id}/${side}-full.webp`,
	};

	await Promise.all([
		putObjectToR2({
			key: keys.thumb,
			body: variants.thumb,
			contentType: "image/webp",
			cacheControl: IMMUTABLE_CACHE_CONTROL,
		}),
		putObjectToR2({
			key: keys.display,
			body: variants.display,
			contentType: "image/webp",
			cacheControl: IMMUTABLE_CACHE_CONTROL,
		}),
		putObjectToR2({
			key: keys.full,
			body: variants.full,
			contentType: "image/webp",
			cacheControl: IMMUTABLE_CACHE_CONTROL,
		}),
	]);

	return {
		url: `${getR2PublicBaseUrl()}/${keys.full}`,
		thumbhash,
		keys,
		sizes: {
			thumb: variants.thumb.byteLength,
			display: variants.display.byteLength,
			full: variants.full.byteLength,
		},
	};
}

function isOwnedR2Host(hostname: string): boolean {
	const normalizedHost = hostname.toLowerCase();
	if (normalizedHost.endsWith(".r2.dev")) {
		return true;
	}

	const configuredDomain = process.env.R2_PUBLIC_DOMAIN?.trim();
	if (!configuredDomain) return false;

	try {
		return new URL(configuredDomain).hostname.toLowerCase() === normalizedHost;
	} catch {
		return false;
	}
}

export function extractR2ProductKeyFromUrl(url: string): string | null {
	try {
		const parsed = new URL(url);
		if (!isOwnedR2Host(parsed.hostname)) {
			return null;
		}
		const key = decodeURIComponent(parsed.pathname).replace(/^\/+/, "");
		return key.startsWith("products/") ? key : null;
	} catch {
		return null;
	}
}

export function extractR2KeysForProductImageUrl(url: string): string[] {
	const key = extractR2ProductKeyFromUrl(url);
	if (!key) return [];

	const canonicalMatch = CANONICAL_KEY_RE.exec(key);
	if (canonicalMatch) {
		const prefix = canonicalMatch[1];
		return [
			`${prefix}thumb.webp`,
			`${prefix}display.webp`,
			`${prefix}full.webp`,
		];
	}

	if (LEGACY_KEY_RE.test(key)) {
		return [key];
	}

	return [];
}

export async function cleanupProductImageUrls(
	urls: Array<string | null | undefined>,
): Promise<void> {
	const keys = Array.from(
		new Set(
			urls.flatMap((url) => (url ? extractR2KeysForProductImageUrl(url) : [])),
		),
	);

	if (keys.length === 0) return;

	try {
		await deleteObjectsFromR2(keys);
	} catch (error) {
		console.error("[product-image] Failed to clean up R2 objects:", error);
	}
}
