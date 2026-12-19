const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_EXEMPT_PREFIXES = ["/api/auth/", "/api/webhooks/"] as const;

export interface CsrfFilterContext {
	handlerType: "serverFn" | "router";
	pathname: string;
	request: Request;
}

function hasExemptPrefix(pathname: string): boolean {
	return CSRF_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isCsrfExemptPathname(pathname: string): boolean {
	if (!hasExemptPrefix(pathname) || pathname.includes("\\")) {
		return false;
	}

	let decoded: string;
	try {
		decoded = decodeURIComponent(pathname);
	} catch {
		return false;
	}

	if (
		!hasExemptPrefix(decoded) ||
		decoded.includes("\\") ||
		pathname.split("/").includes("..") ||
		decoded.split("/").includes("..")
	) {
		return false;
	}

	try {
		const normalizedRaw = new URL(pathname, "http://localhost").pathname;
		const normalizedDecoded = new URL(decoded, "http://localhost").pathname;
		return hasExemptPrefix(normalizedRaw) && hasExemptPrefix(normalizedDecoded);
	} catch {
		return false;
	}
}

export function requiresCsrfCheck(ctx: CsrfFilterContext): boolean {
	if (ctx.handlerType === "serverFn") {
		return true;
	}

	if (SAFE_METHODS.has(ctx.request.method.toUpperCase())) {
		return false;
	}

	return !isCsrfExemptPathname(ctx.pathname);
}
