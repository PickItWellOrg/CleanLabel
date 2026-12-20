import type { BetterAuthOptions } from "better-auth";
import { toLoggableError } from "#/lib/server-error";

/**
 * Keeps query parameters out of Better Auth's logs. `throw` hands unexpected
 * errors to handleAuthRequest, because the router would log them unfiltered.
 */
export const authErrorOptions = {
	logger: {
		log: (level, message, ...args) => {
			console[level](`[auth] ${message}`, ...args.map(toLoggableError));
		},
	},
	onAPIError: { throw: true },
} satisfies Pick<BetterAuthOptions, "logger" | "onAPIError">;

export async function handleAuthRequest(
	handler: (request: Request) => Promise<Response>,
	request: Request,
): Promise<Response> {
	try {
		return await handler(request);
	} catch (error) {
		console.error("[auth] Unexpected error:", toLoggableError(error));
		return new Response(null, { status: 500 });
	}
}
