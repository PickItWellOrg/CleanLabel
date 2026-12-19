import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	HeadObjectCommand,
	ListObjectsV2Command,
	S3Client,
} from "@aws-sdk/client-s3";
import { config } from "dotenv";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ALLOWED_CONTENT_TYPES = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/avif",
]);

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

function getRequiredEnv(
	name:
		| "R2_ACCOUNT_ID"
		| "R2_ACCESS_KEY_ID"
		| "R2_SECRET_ACCESS_KEY"
		| "R2_BUCKET_NAME",
): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required environment variable: ${name}`);
	}
	return value;
}

function normalizeContentType(raw: string | undefined): string {
	return raw?.split(";")[0]?.trim().toLowerCase() || "";
}

async function main(): Promise<void> {
	loadEnvFiles();

	const accountId = getRequiredEnv("R2_ACCOUNT_ID");
	const accessKeyId = getRequiredEnv("R2_ACCESS_KEY_ID");
	const secretAccessKey = getRequiredEnv("R2_SECRET_ACCESS_KEY");
	const bucket = getRequiredEnv("R2_BUCKET_NAME");

	const client = new S3Client({
		region: "auto",
		endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
		credentials: {
			accessKeyId,
			secretAccessKey,
		},
	});

	let continuationToken: string | undefined;
	let scanned = 0;
	let flagged = 0;

	do {
		const page = await client.send(
			new ListObjectsV2Command({
				Bucket: bucket,
				Prefix: "products/",
				ContinuationToken: continuationToken,
			}),
		);

		for (const obj of page.Contents ?? []) {
			const key = obj.Key;
			if (!key) continue;
			scanned += 1;

			const head = await client.send(
				new HeadObjectCommand({
					Bucket: bucket,
					Key: key,
				}),
			);

			const contentType = normalizeContentType(head.ContentType);
			if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
				flagged += 1;
				const lastModified =
					head.LastModified?.toISOString() ??
					obj.LastModified?.toISOString() ??
					"(unknown)";
				console.log(
					`${key}\t${head.ContentType ?? "(missing)"}\t${lastModified}`,
				);
			}
		}

		continuationToken = page.IsTruncated
			? page.NextContinuationToken
			: undefined;
	} while (continuationToken);

	console.log(
		`[audit-r2-content-types] Scanned ${scanned} objects under products/, found ${flagged} unexpected content types.`,
	);
}

main().catch((error: unknown) => {
	console.error(
		"R2 content-type audit failed:",
		error instanceof Error ? error.message : String(error),
	);
	process.exitCode = 1;
});
