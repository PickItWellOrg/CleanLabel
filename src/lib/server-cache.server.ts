interface CacheEntry<T> {
	value: T;
	expiresAt: number;
	tags: ReadonlySet<string>;
}

const DEFAULT_MAX_ENTRIES = 250;

function isTestRuntime(): boolean {
	if (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT) {
		return true;
	}
	return (
		process.execArgv.some(
			(arg) => arg === "--test" || arg.startsWith("--test-"),
		) ||
		process.argv.some((arg) => arg === "--test" || arg.endsWith(".test.ts"))
	);
}

export interface GetOrSetOptions<T> {
	shouldCache?: (value: T) => boolean;
}

export interface ServerCache {
	get<T>(key: string): T | undefined;
	set<T>(key: string, value: T, tags: readonly string[], ttlMs: number): void;
	getOrSet<T>(
		key: string,
		tags: readonly string[],
		ttlMs: number,
		loader: () => Promise<T>,
		options?: GetOrSetOptions<T>,
	): Promise<T>;
	invalidateTags(...tags: string[]): void;
	clear(): void;
}

export function createServerCache(options?: {
	maxEntries?: number;
	bypass?: () => boolean;
}): ServerCache {
	const maxEntries = options?.maxEntries ?? DEFAULT_MAX_ENTRIES;
	const shouldBypass = options?.bypass ?? isTestRuntime;

	const store = new Map<string, CacheEntry<unknown>>();
	const inFlight = new Map<string, Promise<unknown>>();
	let generation = 0;

	const get = <T>(key: string): T | undefined => {
		if (shouldBypass()) return undefined;
		const entry = store.get(key);
		if (!entry) return undefined;
		if (Date.now() >= entry.expiresAt) {
			store.delete(key);
			return undefined;
		}
		// Refresh LRU position
		store.delete(key);
		store.set(key, entry);
		return entry.value as T;
	};

	const set = <T>(
		key: string,
		value: T,
		tags: readonly string[],
		ttlMs: number,
	): void => {
		if (shouldBypass() || ttlMs <= 0) return;
		if (store.has(key)) {
			store.delete(key);
		} else if (store.size >= maxEntries) {
			const oldestKey = store.keys().next().value;
			if (oldestKey !== undefined) {
				store.delete(oldestKey);
			}
		}
		store.set(key, {
			value,
			expiresAt: Date.now() + ttlMs,
			tags: new Set(tags),
		});
	};

	const getOrSet = async <T>(
		key: string,
		tags: readonly string[],
		ttlMs: number,
		loader: () => Promise<T>,
		options?: GetOrSetOptions<T>,
	): Promise<T> => {
		if (shouldBypass()) {
			return loader();
		}

		const cached = get<T>(key);
		if (cached !== undefined) {
			return cached;
		}

		const existing = inFlight.get(key) as Promise<T> | undefined;
		if (existing) {
			return existing;
		}

		const startGeneration = generation;
		const pending = loader()
			.then((result) => {
				if (
					generation === startGeneration &&
					(options?.shouldCache ? options.shouldCache(result) : true)
				) {
					set(key, result, tags, ttlMs);
				}
				return result;
			})
			.finally(() => {
				if (inFlight.get(key) === pending) {
					inFlight.delete(key);
				}
			});

		inFlight.set(key, pending);
		return pending;
	};

	const invalidateTags = (...tags: string[]): void => {
		if (tags.length === 0) return;
		generation += 1;
		for (const [key, entry] of store) {
			if (tags.some((tag) => entry.tags.has(tag))) {
				store.delete(key);
			}
		}
		inFlight.clear();
	};

	const clear = (): void => {
		generation += 1;
		store.clear();
		inFlight.clear();
	};

	return {
		get,
		set,
		getOrSet,
		invalidateTags,
		clear,
	};
}

/**
 * In-memory catalog cache assuming a single long-lived Node.js instance
 * (Railway Hobby per ADR 0009). Scaling horizontally across multiple replicas
 * would allow up to 30–60s cross-replica staleness after admin writes unless
 * backed by shared storage.
 */
export const publicCatalogCache = createServerCache();

export function invalidateCatalogCache(): void {
	publicCatalogCache.invalidateTags("catalog", "categories");
}

export function invalidateCacheTags(...tags: string[]): void {
	publicCatalogCache.invalidateTags(...tags);
}

export function buildSearchPageCacheKey(params: {
	storeId?: string;
	categoryId?: string;
	subCategoryIds?: readonly string[];
	score?: string;
	limit: number;
	offset: number;
}): string {
	return `searchPage:${JSON.stringify({
		s: params.storeId || null,
		c: params.categoryId || null,
		sc: params.subCategoryIds?.length
			? Array.from(new Set(params.subCategoryIds)).sort()
			: null,
		r: params.score || null,
		l: params.limit,
		o: params.offset,
	})}`;
}
