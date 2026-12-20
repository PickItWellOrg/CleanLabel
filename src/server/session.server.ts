import { getRequest } from "@tanstack/react-start/server";
import { auth } from "#/lib/auth";

export type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

const requestSessionCache = new WeakMap<Request, Promise<AuthSession>>();
const freshRequestSessionCache = new WeakMap<Request, Promise<AuthSession>>();

/**
 * Memoizes `auth.api.getSession` per incoming HTTP Request so SSR loaders and
 * concurrent server functions within one request never resolve the session
 * more than once.
 */
export function getRequestSession(options?: {
	disableCookieCache?: boolean;
}): Promise<AuthSession> {
	const request = getRequest();
	const disableCookieCache = options?.disableCookieCache ?? false;
	const cache = disableCookieCache
		? freshRequestSessionCache
		: requestSessionCache;

	const cached = cache.get(request);
	if (cached) return cached;

	const pending = auth.api
		.getSession({
			headers: request.headers,
			...(disableCookieCache ? { query: { disableCookieCache: true } } : {}),
		})
		.catch((err) => {
			cache.delete(request);
			throw err;
		});

	cache.set(request, pending);
	return pending;
}
