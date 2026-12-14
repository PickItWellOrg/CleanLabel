import { pipeline, Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { constants, createBrotliCompress, createGzip } from "node:zlib";

const MIN_COMPRESS_BYTES = 1024;

const COMPRESSIBLE_EXACT_MIMES = new Set([
	"application/json",
	"application/javascript",
	"application/xml",
	"application/xhtml+xml",
	"application/manifest+json",
	"image/svg+xml",
]);

function isCompressibleContentType(contentType: string | null): boolean {
	if (!contentType) return false;
	const mime = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
	if (!mime || mime === "text/event-stream") return false;
	if (mime.startsWith("text/")) return true;
	if (COMPRESSIBLE_EXACT_MIMES.has(mime)) return true;
	return mime.endsWith("+json") || mime.endsWith("+xml");
}

function parseQuality(param: string | undefined): number {
	if (!param) return 1;
	const trimmed = param.trim();
	if (!trimmed.toLowerCase().startsWith("q=")) return 1;
	const value = Number(trimmed.slice(2).trim());
	if (!Number.isFinite(value) || value < 0 || value > 1) return -1;
	return value;
}

function selectEncoding(acceptEncoding: string | null): "br" | "gzip" | null {
	if (!acceptEncoding) return null;

	let brQ: number | undefined;
	let gzipQ: number | undefined;
	let wildcardQ: number | undefined;

	for (const part of acceptEncoding.split(",")) {
		const segments = part.split(";").map((s) => s.trim());
		const coding = segments[0]?.toLowerCase();
		if (!coding) continue;

		let q = 1;
		let invalid = false;
		for (let i = 1; i < segments.length; i += 1) {
			const seg = segments[i];
			if (!seg) continue;
			if (seg.toLowerCase().startsWith("q=")) {
				const parsed = parseQuality(seg);
				if (parsed < 0) {
					invalid = true;
					break;
				}
				q = parsed;
			}
		}
		if (invalid) continue;

		if (coding === "br") {
			brQ = brQ === undefined ? q : Math.max(brQ, q);
		} else if (coding === "gzip" || coding === "x-gzip") {
			gzipQ = gzipQ === undefined ? q : Math.max(gzipQ, q);
		} else if (coding === "*") {
			wildcardQ = wildcardQ === undefined ? q : Math.max(wildcardQ, q);
		}
	}

	const effectiveBr = brQ ?? wildcardQ ?? 0;
	const effectiveGzip = gzipQ ?? wildcardQ ?? 0;

	if (effectiveBr <= 0 && effectiveGzip <= 0) return null;
	return effectiveBr >= effectiveGzip ? "br" : "gzip";
}

function appendVaryAcceptEncoding(headers: Headers): void {
	const existing = headers.get("vary");
	if (!existing) {
		headers.set("Vary", "Accept-Encoding");
		return;
	}
	const tokens = existing
		.split(",")
		.map((token) => token.trim().toLowerCase())
		.filter(Boolean);
	if (tokens.includes("*") || tokens.includes("accept-encoding")) {
		return;
	}
	headers.append("Vary", "Accept-Encoding");
}

export function compressResponseIfEligible(
	req: Request,
	res: Response,
): Response {
	if (req.method === "HEAD") return res;
	if (
		!res.body ||
		res.status < 200 ||
		res.status === 204 ||
		res.status === 205 ||
		res.status === 304
	) {
		return res;
	}
	if (res.headers.has("content-encoding")) return res;

	const cacheControl = res.headers.get("cache-control");
	if (cacheControl && /\bno-transform\b/i.test(cacheControl)) {
		return res;
	}

	const contentLengthHeader = res.headers.get("content-length");
	if (contentLengthHeader !== null) {
		const contentLength = Number(contentLengthHeader);
		if (Number.isFinite(contentLength) && contentLength < MIN_COMPRESS_BYTES) {
			return res;
		}
	}

	if (!isCompressibleContentType(res.headers.get("content-type"))) {
		return res;
	}

	const encoding = selectEncoding(req.headers.get("accept-encoding"));
	if (!encoding) return res;

	const compressor =
		encoding === "br"
			? createBrotliCompress({
					params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
					flush: constants.BROTLI_OPERATION_FLUSH,
				})
			: createGzip({
					level: 6,
					flush: constants.Z_SYNC_FLUSH,
				});

	const source = Readable.fromWeb(res.body as unknown as NodeReadableStream);

	const signal = req.signal;
	const onAbort = () => {
		source.destroy();
		compressor.destroy();
	};
	if (signal) {
		if (signal.aborted) {
			onAbort();
		} else {
			signal.addEventListener("abort", onAbort, { once: true });
		}
	}

	pipeline(source, compressor, () => {
		signal?.removeEventListener("abort", onAbort);
	});

	const compressedBody = Readable.toWeb(
		compressor,
	) as unknown as ReadableStream<Uint8Array>;

	const headers = new Headers(res.headers);
	headers.set("Content-Encoding", encoding);
	appendVaryAcceptEncoding(headers);
	headers.delete("Content-Length");

	const etag = headers.get("etag");
	if (etag && !etag.startsWith("W/") && !etag.startsWith("w/")) {
		headers.set("ETag", `W/${etag}`);
	}

	return new Response(compressedBody, {
		status: res.status,
		statusText: res.statusText,
		headers,
	});
}
