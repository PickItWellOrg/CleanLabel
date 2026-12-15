import { registerHooks } from "node:module";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_stat_statements } from "@electric-sql/pglite/contrib/pg_stat_statements";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { type PgliteDatabase, drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as appSchema from "../../src/db/app-schema";
import * as authSchema from "../../src/db/auth-schema";

const schema = { ...authSchema, ...appSchema };

export let db: PgliteDatabase<typeof schema>;
export const adminMiddleware = Symbol("adminMiddleware");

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
				specifier === "./auth-functions" ||
				specifier === "@tanstack/react-start"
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
export function createServerFn() {
	let validate = (data: unknown): unknown => data;
	let requiresMiddleware = false;
	const builder = {
		middleware(chain: unknown[]) {
			requiresMiddleware = chain.length > 0;
			return builder;
		},
		validator(validator: (data: unknown) => unknown) {
			validate = validator;
			return builder;
		},
		handler(handler: (args: { data: unknown }) => unknown) {
			return async ({ data }: { data?: unknown } = {}) => {
				if (requiresMiddleware) {
					throw new Error("This fixture does not run server middleware");
				}
				return handler({ data: validate(data) });
			};
		},
	};
	return builder;
}
