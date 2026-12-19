import {
	createCsrfMiddleware,
	createMiddleware,
	createStart,
} from "@tanstack/react-start";
import { requiresCsrfCheck } from "#/lib/csrf-filter";
import {
	getR2AccountId,
	getR2BucketName,
	getR2PublicDomain,
} from "#/utils/safe-envs";

const NOINDEX_PATH_PREFIXES = [
	"/app",
	"/admin",
	"/api",
	"/login",
	"/signup",
	"/forgot-password",
	"/reset-password",
] as const;

const PRIVATE_NO_CACHE_PATH_PREFIXES = ["/app"] as const;
const PRIVATE_NO_STORE_PATH_PREFIXES = ["/admin", "/api"] as const;

function normalizeHost(request: Request, url: URL): string {
	const forwardedHost = request.headers
		.get("x-forwarded-host")
		?.split(",")[0]
		?.trim();
	const rawHost = forwardedHost || request.headers.get("host") || url.host;
	return rawHost.toLowerCase().replace(/:\d+$/, "");
}

function isNoindexPathname(pathname: string): boolean {
	return NOINDEX_PATH_PREFIXES.some(
		(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
	);
}

function isPrivateNoCachePathname(pathname: string): boolean {
	return PRIVATE_NO_CACHE_PATH_PREFIXES.some(
		(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
	);
}

function isPrivateNoStorePathname(pathname: string): boolean {
	return PRIVATE_NO_STORE_PATH_PREFIXES.some(
		(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
	);
}

function resolveOrigin(rawValue: string): string | null {
	const trimmed = rawValue.trim();
	if (!trimmed) return null;
	try {
		return new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`)
			.origin;
	} catch {
		return null;
	}
}

let cachedCsp: string | null = null;

function getContentSecurityPolicy(): string {
	if (cachedCsp) return cachedCsp;

	let r2PublicOrigin: string | null = null;
	let r2S3Origin: string | null = null;
	let r2BucketS3Origin: string | null = null;
	try {
		r2PublicOrigin = resolveOrigin(getR2PublicDomain());
		const accountId = getR2AccountId().trim();
		const bucketName = getR2BucketName().trim();
		if (accountId) {
			r2S3Origin = `https://${accountId}.r2.cloudflarestorage.com`;
			if (bucketName) {
				r2BucketS3Origin = `https://${bucketName}.${accountId}.r2.cloudflarestorage.com`;
			}
		}
	} catch {
		// Fallback gracefully if R2 envs are missing in non-upload environments
	}

	const imgSrc = [
		"'self'",
		"data:",
		"blob:",
		"https://lh3.googleusercontent.com",
		r2PublicOrigin,
	]
		.filter(Boolean)
		.join(" ");

	const connectSrc = [
		"'self'",
		r2PublicOrigin,
		r2S3Origin,
		r2BucketS3Origin,
		process.env.NODE_ENV !== "production" ? "ws: wss:" : null,
	]
		.filter(Boolean)
		.join(" ");

	const csp = [
		"default-src 'self'",
		"script-src 'self' 'unsafe-inline'",
		"style-src 'self' 'unsafe-inline'",
		`img-src ${imgSrc}`,
		`connect-src ${connectSrc}`,
		"worker-src 'self' blob:",
		"font-src 'self' data:",
		"frame-ancestors 'none'",
		"base-uri 'self'",
		"form-action 'self' https://accounts.google.com",
	].join("; ");

	if (process.env.NODE_ENV === "production") {
		cachedCsp = csp;
	}
	return csp;
}

const csrfMiddleware = createCsrfMiddleware({
	filter: requiresCsrfCheck,
});

const securityHeadersMiddleware = createMiddleware().server(
	async ({ request, next }) => {
		const url = new URL(request.url);
		const host = normalizeHost(request, url);

		if (host === "www.pickitwell.ro") {
			return new Response(null, {
				status: 301,
				headers: {
					Location: `https://pickitwell.ro${url.pathname}${url.search}`,
				},
			});
		}

		const result = await next();
		const headersToApply: Array<[string, string]> = [
			["X-Content-Type-Options", "nosniff"],
			["X-Frame-Options", "DENY"],
			["Referrer-Policy", "strict-origin-when-cross-origin"],
			["Permissions-Policy", "camera=(self), microphone=(), geolocation=()"],
			["Content-Security-Policy", getContentSecurityPolicy()],
		];

		const forwardedProto = request.headers
			.get("x-forwarded-proto")
			?.split(",")[0]
			?.trim()
			?.toLowerCase();
		if (
			url.protocol === "https:" ||
			forwardedProto === "https" ||
			host === "pickitwell.ro"
		) {
			headersToApply.push([
				"Strict-Transport-Security",
				"max-age=31536000; includeSubDomains",
			]);
		}

		if (host !== "pickitwell.ro" || isNoindexPathname(url.pathname)) {
			headersToApply.push(["X-Robots-Tag", "noindex, nofollow"]);
		}

		if (!result.response.headers.has("Cache-Control")) {
			if (isPrivateNoCachePathname(url.pathname)) {
				headersToApply.push(["Cache-Control", "private, no-cache"]);
			} else if (isPrivateNoStorePathname(url.pathname)) {
				headersToApply.push(["Cache-Control", "private, no-store"]);
			}
		}

		try {
			for (const [key, value] of headersToApply) {
				result.response.headers.set(key, value);
			}
			return result;
		} catch {
			const clonedHeaders = new Headers(result.response.headers);
			for (const [key, value] of headersToApply) {
				clonedHeaders.set(key, value);
			}
			return {
				...result,
				response: new Response(result.response.body, {
					status: result.response.status,
					statusText: result.response.statusText,
					headers: clonedHeaders,
				}),
			};
		}
	},
);

export const startInstance = createStart(() => ({
	requestMiddleware: [csrfMiddleware, securityHeadersMiddleware],
}));
