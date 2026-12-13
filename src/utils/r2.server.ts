import {
	DeleteObjectsCommand,
	GetObjectCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

const DELETE_BATCH_SIZE = 1000;

let cachedClientKey: string | null = null;
let cachedS3Client: S3Client | null = null;

function getRequiredR2Env(
	name:
		| "R2_ACCOUNT_ID"
		| "R2_ACCESS_KEY_ID"
		| "R2_SECRET_ACCESS_KEY"
		| "R2_BUCKET_NAME"
		| "R2_PUBLIC_DOMAIN",
): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required R2 environment variable: ${name}`);
	}
	return value;
}

function getS3Client(): S3Client {
	const accountId = getRequiredR2Env("R2_ACCOUNT_ID");
	const accessKeyId = getRequiredR2Env("R2_ACCESS_KEY_ID");
	const secretAccessKey = getRequiredR2Env("R2_SECRET_ACCESS_KEY");
	const clientKey = `${accountId}:${accessKeyId}`;

	if (!cachedS3Client || cachedClientKey !== clientKey) {
		cachedS3Client = new S3Client({
			region: "auto",
			endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
			credentials: {
				accessKeyId,
				secretAccessKey,
			},
		});
		cachedClientKey = clientKey;
	}

	return cachedS3Client;
}

function getR2BucketName(): string {
	return getRequiredR2Env("R2_BUCKET_NAME");
}

export function getR2PublicBaseUrl(): string {
	return getRequiredR2Env("R2_PUBLIC_DOMAIN").replace(/\/+$/, "");
}

export function getMediaOrigin(): string | null {
	const raw = process.env.R2_PUBLIC_DOMAIN?.trim();
	if (!raw) return null;
	try {
		return new URL(raw).origin;
	} catch {
		return null;
	}
}

export async function generatePresignedUploadUrl(
	key: string,
	contentType: string,
	contentLength: number,
) {
	const command = new PutObjectCommand({
		Bucket: getR2BucketName(),
		Key: key,
		ContentType: contentType,
		ContentLength: contentLength,
		CacheControl: IMMUTABLE_CACHE_CONTROL,
	});

	// URL expires in 5 minutes
	const uploadUrl = await getSignedUrl(getS3Client(), command, {
		expiresIn: 300,
	});
	const publicUrl = `${getR2PublicBaseUrl()}/${key}`;

	return { uploadUrl, publicUrl, cacheControl: IMMUTABLE_CACHE_CONTROL };
}

export async function putObjectToR2({
	key,
	body,
	contentType,
	cacheControl = IMMUTABLE_CACHE_CONTROL,
}: {
	key: string;
	body: Buffer | Uint8Array;
	contentType: string;
	cacheControl?: string;
}): Promise<void> {
	await getS3Client().send(
		new PutObjectCommand({
			Bucket: getR2BucketName(),
			Key: key,
			Body: body,
			ContentType: contentType,
			CacheControl: cacheControl,
		}),
	);
}

export async function getObjectFromR2(key: string): Promise<Buffer> {
	const response = await getS3Client().send(
		new GetObjectCommand({
			Bucket: getR2BucketName(),
			Key: key,
		}),
	);

	if (!response.Body) {
		throw new Error(`Empty response body when reading R2 object: ${key}`);
	}

	const bytes = await response.Body.transformToByteArray();
	return Buffer.from(bytes);
}

export async function deleteObjectsFromR2(keys: string[]): Promise<void> {
	const uniqueKeys = Array.from(
		new Set(keys.map((key) => key.trim()).filter(Boolean)),
	);
	if (uniqueKeys.length === 0) return;

	const client = getS3Client();
	const bucket = getR2BucketName();

	for (let i = 0; i < uniqueKeys.length; i += DELETE_BATCH_SIZE) {
		const chunk = uniqueKeys.slice(i, i + DELETE_BATCH_SIZE);
		const result = await client.send(
			new DeleteObjectsCommand({
				Bucket: bucket,
				Delete: {
					Objects: chunk.map((Key) => ({ Key })),
					Quiet: true,
				},
			}),
		);

		if (result.Errors && result.Errors.length > 0) {
			console.error("[r2] Some objects failed to delete:", result.Errors);
		}
	}
}
