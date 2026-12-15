import { AsyncLocalStorage } from "node:async_hooks";
import { registerHooks } from "node:module";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_stat_statements } from "@electric-sql/pglite/contrib/pg_stat_statements";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { and, eq, gt } from "drizzle-orm";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as appSchema from "../../src/db/app-schema";
import * as authSchema from "../../src/db/auth-schema";

const schema = { ...authSchema, ...appSchema };

export let db: PgliteDatabase<typeof schema>;

type RequestState = {
	request: Request;
	responseHeaders: Headers;
	responseStatus: number;
	requestData: unknown[];
};

const requests = new AsyncLocalStorage<RequestState>();

export function createPostgresRequest(sessionToken?: string) {
	const state: RequestState = {
		request: new Request("http://fixture.test", {
			headers: sessionToken ? { Authorization: sessionToken } : {},
		}),
		responseHeaders: new Headers(),
		responseStatus: 200,
		requestData: [],
	};
	return {
		state,
		run: <T>(callback: () => T) => requests.run(state, callback),
	};
}

function requestState() {
	const state = requests.getStore();
	if (!state) throw new Error("Run the handler in a fixture request");
	return state;
}

export function getRequest() {
	return requestState().request;
}

export function setResponseStatus(status: number) {
	requestState().responseStatus = status;
}

export function setResponseHeader(name: string, value: string) {
	requestState().responseHeaders.set(name, value);
}

export const auth = {
	api: {
		async getSession({ headers }: { headers: Headers }) {
			const token = headers.get("Authorization");
			if (!token) return null;

			const row = await db.query.session.findFirst({
				where: and(
					eq(authSchema.session.token, token),
					gt(authSchema.session.expiresAt, new Date()),
				),
				with: { user: true },
			});
			if (!row) return null;

			const { user, ...session } = row;
			return { session, user };
		},
	},
};

export async function createPostgresFixture(t: TestContext) {
	const client = new PGlite({
		extensions: { pg_stat_statements, pg_trgm, unaccent },
	});
	t.after(() => client.close());
	db = drizzle(client, { schema });
	await migrate(db, {
		migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
	});

	// Redirect application imports before loading the query modules in the test.
	const hooks = registerHooks({
		resolve(specifier, context, nextResolve) {
			if (
				specifier === "#/db" ||
				specifier === "#/lib/auth" ||
				specifier === "@tanstack/react-start" ||
				specifier === "@tanstack/react-start/server"
			) {
				return { url: import.meta.url, shortCircuit: true };
			}
			return nextResolve(specifier, context);
		},
	});
	t.after(() => hooks.deregister());
	return client;
}

// Node runs the source without the TanStack Start server-function transform.
type Middleware = (args: {
	next: (args: { context: unknown }) => unknown;
}) => unknown;

export function createMiddleware() {
	return { server: (middleware: Middleware) => middleware };
}

export function createServerFn() {
	let validate = (data: unknown): unknown => data;
	let middleware: Middleware | undefined;
	const builder = {
		middleware(chain: Middleware[]) {
			if (chain.length > 1) throw new Error("Expected one server middleware");
			middleware = chain[0];
			return builder;
		},
		validator(validator: (data: unknown) => unknown) {
			validate = validator;
			return builder;
		},
		handler(handler: (args: { data: unknown; context?: unknown }) => unknown) {
			return async ({ data }: { data?: unknown } = {}) => {
				requests.getStore()?.requestData.push(data);
				const next = ({ context }: { context?: unknown } = {}) =>
					handler({ data: validate(data), context });
				return middleware ? middleware({ next }) : next();
			};
		},
	};
	return builder;
}
