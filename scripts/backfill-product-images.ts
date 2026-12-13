import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { asc, eq, isNotNull, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as appSchema from "../src/db/app-schema";
import {
	isCanonicalProductImageUrl,
	type ProductImageSide,
} from "../src/lib/product-image";
import {
	extractR2KeysForProductImageUrl,
	extractR2ProductKeyFromUrl,
	uploadProcessedProductImage,
} from "../src/lib/product-image.server";
import {
	deleteObjectsFromR2,
	getObjectFromR2,
	getR2PublicBaseUrl,
} from "../src/utils/r2.server";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFiles(): void {
	const envLocalPath = resolve(projectRoot, ".env.local");
	const envPath = resolve(projectRoot, ".env");

	// Load .env.local first, then .env, both with override: false so shell > .env.local > .env
	if (existsSync(envLocalPath)) {
		config({ path: envLocalPath, override: false, quiet: true });
	}
	if (existsSync(envPath)) {
		config({ path: envPath, override: false, quiet: true });
	}
}

interface CliOptions {
	dryRun: boolean;
	deleteOld: boolean;
	limit?: number;
	help: boolean;
}

function parseCliArgs(args: string[]): CliOptions {
	const options: CliOptions = {
		dryRun: false,
		deleteOld: false,
		help: false,
	};

	for (let i = 0; i < args.length; i += 1) {
		const arg = args[i];
		if (arg === "--dry-run") {
			options.dryRun = true;
		} else if (arg === "--delete-old") {
			options.deleteOld = true;
		} else if (arg === "--help" || arg === "-h") {
			options.help = true;
		} else if (arg.startsWith("--limit=")) {
			const parsed = Number.parseInt(arg.slice("--limit=".length), 10);
			if (!Number.isFinite(parsed) || parsed <= 0) {
				throw new Error(`Invalid --limit value: ${arg}`);
			}
			options.limit = parsed;
		} else if (arg === "--limit") {
			const next = args[i + 1];
			const parsed = Number.parseInt(next ?? "", 10);
			if (!next || !Number.isFinite(parsed) || parsed <= 0) {
				throw new Error(`Invalid --limit value: ${next ?? "(missing)"}`);
			}
			options.limit = parsed;
			i += 1;
		} else {
			throw new Error(`Unknown option: ${arg}`);
		}
	}

	return options;
}

function printHelp(): void {
	console.log(`Product Image Backfill CLI

Usage:
  npm run db:backfill:images -- [--dry-run] [--limit=N] [--delete-old]

Options:
  --dry-run      Discover and report eligible product images without modifying R2 or Postgres
  --limit=N      Process at most N products (ordered by createdAt, id)
  --delete-old   Delete source R2 objects after DB update succeeds (kept untouched by default)
  --help, -h     Show this help message

Environment:
  Precedence: shell env > .env.local > .env
  Requires DATABASE_URL_UNPOOLED (or DATABASE_URL) and R2_* variables.
`);
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isSideAlreadyMigrated(
	url: string,
	thumbhash: string | null,
	side: ProductImageSide,
	publicBaseUrl: string,
): boolean {
	if (!thumbhash) return false;
	if (!url.startsWith(`${publicBaseUrl}/`)) return false;
	if (!isCanonicalProductImageUrl(url)) return false;
	return new RegExp(`/${side}-full\\.webp(?:\\?.*)?$`, "i").test(url);
}

async function main(): Promise<void> {
	loadEnvFiles();
	const options = parseCliArgs(process.argv.slice(2));

	if (options.help) {
		printHelp();
		return;
	}

	const connectionString =
		process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
	if (!connectionString) {
		throw new Error(
			"Missing DATABASE_URL_UNPOOLED or DATABASE_URL environment variable.",
		);
	}

	const publicBaseUrl = getR2PublicBaseUrl();

	const pool = new pg.Pool({ connectionString, max: 2 });
	const db = drizzle(pool, { schema: appSchema });

	const stats = {
		productsScanned: 0,
		processed: 0,
		skippedMigrated: 0,
		skippedExternal: 0,
		failed: 0,
		deletedOldObjects: 0,
		sourceBytes: 0,
		fullBytes: 0,
		thumbBytes: 0,
	};

	try {
		const baseQuery = db
			.select({
				id: appSchema.products.id,
				name: appSchema.products.name,
				imageFrontUrl: appSchema.products.imageFrontUrl,
				imageFrontThumbhash: appSchema.products.imageFrontThumbhash,
				imageBackUrl: appSchema.products.imageBackUrl,
				imageBackThumbhash: appSchema.products.imageBackThumbhash,
			})
			.from(appSchema.products)
			.where(
				or(
					isNotNull(appSchema.products.imageFrontUrl),
					isNotNull(appSchema.products.imageBackUrl),
				),
			)
			.orderBy(asc(appSchema.products.createdAt), asc(appSchema.products.id));

		const productRows =
			options.limit !== undefined
				? await baseQuery.limit(options.limit)
				: await baseQuery;

		stats.productsScanned = productRows.length;

		console.log(
			`[backfill] Scanning ${productRows.length} products (target=${publicBaseUrl}, dryRun=${options.dryRun}, deleteOld=${options.deleteOld})`,
		);

		for (const product of productRows) {
			const sides: Array<{
				side: ProductImageSide;
				url: string | null;
				thumbhash: string | null;
			}> = [
				{
					side: "front",
					url: product.imageFrontUrl,
					thumbhash: product.imageFrontThumbhash,
				},
				{
					side: "back",
					url: product.imageBackUrl,
					thumbhash: product.imageBackThumbhash,
				},
			];

			for (const entry of sides) {
				const { side, url, thumbhash } = entry;
				if (!url) continue;

				if (isSideAlreadyMigrated(url, thumbhash, side, publicBaseUrl)) {
					stats.skippedMigrated += 1;
					continue;
				}

				const sourceKey = extractR2ProductKeyFromUrl(url);
				if (!sourceKey) {
					console.log(
						`[skip:external] product=${product.id} (${product.name}) side=${side} url=${url}`,
					);
					stats.skippedExternal += 1;
					continue;
				}

				if (options.dryRun) {
					console.log(
						`[dry-run] Would migrate product=${product.id} (${product.name}) side=${side} key=${sourceKey}`,
					);
					stats.processed += 1;
					continue;
				}

				try {
					const sourceBuffer = await getObjectFromR2(sourceKey);
					const uploaded = await uploadProcessedProductImage({
						buffer: sourceBuffer,
						side,
					});

					if (side === "front") {
						await db
							.update(appSchema.products)
							.set({
								imageFrontUrl: uploaded.url,
								imageFrontThumbhash: uploaded.thumbhash,
							})
							.where(eq(appSchema.products.id, product.id));
					} else {
						await db
							.update(appSchema.products)
							.set({
								imageBackUrl: uploaded.url,
								imageBackThumbhash: uploaded.thumbhash,
							})
							.where(eq(appSchema.products.id, product.id));
					}

					stats.processed += 1;
					stats.sourceBytes += sourceBuffer.byteLength;
					stats.fullBytes += uploaded.sizes.full;
					stats.thumbBytes += uploaded.sizes.thumb;

					console.log(
						`[migrated] product=${product.id} side=${side} src=${formatBytes(sourceBuffer.byteLength)} -> thumb=${formatBytes(uploaded.sizes.thumb)} display=${formatBytes(uploaded.sizes.display)} full=${formatBytes(uploaded.sizes.full)}`,
					);

					if (options.deleteOld) {
						const newKeys = new Set(Object.values(uploaded.keys));
						const candidateOldKeys = extractR2KeysForProductImageUrl(url);
						const keysToDelete = (
							candidateOldKeys.length > 0 ? candidateOldKeys : [sourceKey]
						).filter((key) => !newKeys.has(key));

						if (keysToDelete.length > 0) {
							await deleteObjectsFromR2(keysToDelete);
							stats.deletedOldObjects += keysToDelete.length;
						}
					}
				} catch (error) {
					stats.failed += 1;
					console.error(
						`[failed] product=${product.id} (${product.name}) side=${side} key=${sourceKey}:`,
						error instanceof Error ? error.message : String(error),
					);
				}
			}
		}

		const bytesSavedFull = Math.max(0, stats.sourceBytes - stats.fullBytes);
		const bytesSavedThumb = Math.max(0, stats.sourceBytes - stats.thumbBytes);

		console.log("\n=== Product Image Backfill Summary ===");
		console.log(`Products scanned:          ${stats.productsScanned}`);
		console.log(
			`${options.dryRun ? "Eligible sides (dry-run):" : "Migrated sides:"}          ${stats.processed}`,
		);
		console.log(`Skipped (already current): ${stats.skippedMigrated}`);
		console.log(`Skipped (external URL):    ${stats.skippedExternal}`);
		console.log(`Failed sides:              ${stats.failed}`);
		if (!options.dryRun) {
			console.log(
				`Source bytes read:         ${formatBytes(stats.sourceBytes)}`,
			);
			console.log(
				`Saved vs full WebP:        ${formatBytes(bytesSavedFull)} (full total ${formatBytes(stats.fullBytes)})`,
			);
			console.log(
				`Saved for card thumbs:     ${formatBytes(bytesSavedThumb)} (thumb total ${formatBytes(stats.thumbBytes)})`,
			);
			if (options.deleteOld) {
				console.log(`Old R2 objects deleted:    ${stats.deletedOldObjects}`);
			}
		}

		if (stats.failed > 0) {
			process.exitCode = 1;
		}
	} finally {
		await pool.end();
	}
}

main().catch((error: unknown) => {
	const cause =
		error && typeof error === "object" && "cause" in error
			? (error as { cause?: unknown }).cause
			: undefined;
	const causeMessage =
		cause instanceof Error
			? cause.message
			: cause
				? String(cause)
				: undefined;
	console.error(
		"Backfill failed:",
		error instanceof Error ? error.message : String(error),
		causeMessage ? `\nCause: ${causeMessage}` : "",
	);
	process.exitCode = 1;
});
