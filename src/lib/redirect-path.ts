const FALLBACK_REDIRECT_PATH = "/app";
const BASE_ORIGIN = "https://pickitwell.invalid";
// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters and backslashes in redirect targets
const DISALLOWED_REDIRECT_CHARS = /[\u0000-\u001f\u007f\\]/;

export function sanitizeRedirectPath(redirect?: string): string {
	if (typeof redirect !== "string" || !redirect.startsWith("/")) {
		return FALLBACK_REDIRECT_PATH;
	}
	if (DISALLOWED_REDIRECT_CHARS.test(redirect)) {
		return FALLBACK_REDIRECT_PATH;
	}

	let parsed: URL;
	try {
		parsed = new URL(redirect, BASE_ORIGIN);
	} catch {
		return FALLBACK_REDIRECT_PATH;
	}

	if (parsed.origin !== BASE_ORIGIN) {
		return FALLBACK_REDIRECT_PATH;
	}
	if (parsed.pathname.startsWith("//")) {
		return FALLBACK_REDIRECT_PATH;
	}
	if (parsed.pathname === "/login" || parsed.pathname === "/signup") {
		return FALLBACK_REDIRECT_PATH;
	}

	return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
