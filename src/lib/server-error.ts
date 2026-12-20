const MAX_CAUSE_DEPTH = 5;
const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;

export interface DatabaseErrorDescription {
	code?: string;
	message: string;
	query?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isDrizzleQueryErrorShape(record: Record<string, unknown>): boolean {
	return typeof record.query === "string" && Array.isArray(record.params);
}

function isPostgresErrorShape(record: Record<string, unknown>): boolean {
	return (
		typeof record.code === "string" &&
		SQLSTATE_PATTERN.test(record.code) &&
		(typeof record.severity === "string" || typeof record.routine === "string")
	);
}

export function describeDatabaseError(
	error: unknown,
): DatabaseErrorDescription | null {
	const seen = new Set<object>();
	let current: unknown = error;
	let matched = false;
	let code: string | undefined;
	let query: string | undefined;
	let innermostMessage: string | undefined;

	for (let depth = 0; depth <= MAX_CAUSE_DEPTH; depth += 1) {
		if (!isRecord(current) || seen.has(current)) break;
		seen.add(current);

		const isDrizzle = isDrizzleQueryErrorShape(current);
		const isPostgres = isPostgresErrorShape(current);

		if (isDrizzle) {
			matched = true;
			if (query === undefined && typeof current.query === "string") {
				query = current.query;
			}
		}

		if (isPostgres) {
			matched = true;
			if (code === undefined && typeof current.code === "string") {
				code = current.code;
			}
		}

		// DrizzleQueryError.message embeds query params, while Postgres drivers
		// such as PGlite also attach query/params alongside a safe server message.
		if (
			matched &&
			(!isDrizzle || isPostgres) &&
			typeof current.message === "string"
		) {
			const trimmed = current.message.trim();
			const embedsParams =
				trimmed.startsWith("Failed query:") && trimmed.includes("\nparams:");
			if (trimmed.length > 0 && !embedsParams) {
				innermostMessage = trimmed;
			}
		}

		current = current.cause;
	}

	if (!matched) return null;

	const description: DatabaseErrorDescription = {
		message: innermostMessage ?? "Database error",
	};
	if (code !== undefined) {
		description.code = code;
	}
	if (query !== undefined) {
		description.query = query;
	}
	return description;
}

export function toClientError(error: unknown): unknown {
	return describeDatabaseError(error)
		? new Error("Internal server error")
		: error;
}

export function toLoggableError(error: unknown): unknown {
	return describeDatabaseError(error) ?? error;
}

export async function withClientSafeErrors<T>(
	run: () => Promise<T>,
): Promise<T> {
	try {
		return await run();
	} catch (error) {
		const described = describeDatabaseError(error);
		if (described) {
			console.error("[server-fn] Database error", described);
			throw new Error("Internal server error");
		}
		throw error;
	}
}
