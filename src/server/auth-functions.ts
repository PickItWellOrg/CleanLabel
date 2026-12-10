import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseStatus } from "@tanstack/react-start/server";
import { auth } from "#/lib/auth";

export const authMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const session = await auth.api.getSession({
			headers: getRequest().headers,
		});
		if (!session) {
			setResponseStatus(401);
			throw new Response("Unauthorized", { status: 401 });
		}
		return next({ context: { session } });
	},
);

export const adminMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const session = await auth.api.getSession({
			headers: getRequest().headers,
		});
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
		return await auth.api.getSession({
			headers: getRequest().headers,
		});
	},
);

export const ensureSession = createServerFn({ method: "GET" }).handler(
	async () => {
		const session = await auth.api.getSession({
			headers: getRequest().headers,
		});

		if (!session) {
			setResponseStatus(401);
			throw new Error("Unauthorized");
		}

		return session;
	},
);
