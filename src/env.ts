import { z } from "zod";

const optionalEnvString = z
	.string()
	.optional()
	.transform((value) => {
		const trimmed = value?.trim();
		return trimmed && trimmed.length > 0 ? trimmed : undefined;
	});

const serverEnvSchema = z
	.object({
		DATABASE_URL: z.url(),
		DATABASE_URL_UNPOOLED: z.url(),
		BETTER_AUTH_URL: z.url(),
		BETTER_AUTH_SECRET: z.string(),
		BETTER_AUTH_API_KEY: z.string(),
		NEON_BRANCH: z.string(),
		NEON_AUTH_BASE_URL: z.url(),
		NEON_AUTH_JWKS_URL: z.url(),
		R2_ACCOUNT_ID: z.string(),
		R2_ACCESS_KEY_ID: z.string(),
		R2_SECRET_ACCESS_KEY: z.string(),
		R2_BUCKET_NAME: z.string(),
		R2_PUBLIC_DOMAIN: z.string(),
		GOOGLE_CLIENT_ID: z.string(),
		GOOGLE_CLIENT_SECRET: z.string(),
		RESEND_API_KEY: optionalEnvString,
		RESEND_WEBHOOK_SECRET: optionalEnvString,
	})
	.superRefine((data, ctx) => {
		if (process.env.NODE_ENV === "production" && !data.RESEND_API_KEY) {
			ctx.addIssue({
				code: "custom",
				path: ["RESEND_API_KEY"],
				message: "RESEND_API_KEY is required in production",
			});
		}
	});

const clientEnvSchema = z.object({
	VITE_APP_TITLE: z.string().min(1).optional(),
});

// Server environment variables are validated at runtime from process.env
export const getServerEnv = () => serverEnvSchema.parse(process.env);

// Client environment variables are injected at build time and can be validated immediately
export const clientEnv = clientEnvSchema.parse(import.meta.env);
