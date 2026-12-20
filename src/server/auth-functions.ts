import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { getRequestSession } from "./session.server";

export const authMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const session = await getRequestSession();
		if (!session) {
			setResponseStatus(401);
			throw new Response("Unauthorized", { status: 401 });
		}
		return next({ context: { session } });
	},
);

export const adminMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		// Bypass cookie cache for privileged admin checks so role revocation is immediate.
		const session = await getRequestSession({ disableCookieCache: true });
		if (!session) {
			setResponseStatus(401);
			throw new Response("Unauthorized", { status: 401 });
		}
		if (session.user.role !== "admin") {
			setResponseStatus(403);
			throw new Response("Forbidden", { status: 403 });
		}
		return next({ context: { session } });
	},
);

export const getSession = createServerFn({ method: "GET" }).handler(
	async () => {
		return await getRequestSession();
	},
);

export const ensureSession = createServerFn({ method: "GET" }).handler(
	async () => {
		const session = await getRequestSession();

		if (!session) {
			setResponseStatus(401);
			throw new Error("Unauthorized");
		}

		return session;
	},
);
