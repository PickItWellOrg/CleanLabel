const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_EXEMPT_PREFIXES = ["/api/auth/", "/api/webhooks/"] as const;

export interface CsrfFilterContext {
	handlerType: "serverFn" | "router";
	pathname: string;
	request: Request;
}

function isCsrfExemptPathname(pathname: string): boolean {
	// The router decodes paths, so one that is encoded or walks up the tree may
	// not end up where its prefix suggests. Those never qualify.
	if (/[%\\]|\.\./.test(pathname)) {
		return false;
	}
	return CSRF_EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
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
