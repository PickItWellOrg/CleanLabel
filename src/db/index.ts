import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { getDatabaseUrl } from "#/utils/safe-envs";
import * as appSchema from "./app-schema";
import * as authSchema from "./auth-schema";

export const pool = new pg.Pool({
	connectionString: getDatabaseUrl(),
	max: 15,
	idleTimeoutMillis: 30_000,
	connectionTimeoutMillis: 10_000,
});

pool.on("error", (err) => {
	console.error("[db] Unexpected idle PostgreSQL client error:", err);
});

export const db = drizzle(pool, {
	schema: { ...authSchema, ...appSchema },
});
