import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import {
	getBetterAuthSecret,
	getBetterAuthUrl,
	getGoogleClientId,
	getGoogleClientSecret,
} from "#/utils/safe-envs";
import { db } from "@/db/index";

function getTrustedOrigins(): string[] {
	const origins = new Set<string>();
	try {
		origins.add(new URL(getBetterAuthUrl()).origin);
	} catch {
		// Ignore malformed BETTER_AUTH_URL during static analysis
	}
	if (process.env.NODE_ENV === "production") {
		origins.add("https://pickitwell.ro");
		origins.add("https://www.pickitwell.ro");
	}
	return Array.from(origins);
}

export const auth = betterAuth({
	database: drizzleAdapter(db, { provider: "pg" }),
	baseURL: getBetterAuthUrl(),
	secret: getBetterAuthSecret(),
	trustedOrigins: getTrustedOrigins(),
	rateLimit: {
		enabled: process.env.NODE_ENV === "production",
		window: 60,
		max: 60,
		customRules: {
			"/sign-in/*": {
				window: 60,
				max: 10,
			},
			"/sign-up/*": {
				window: 60,
				max: 5,
			},
			"/request-password-reset": {
				window: 60,
				max: 5,
			},
		},
	},
	advanced: {
		ipAddress: {
			ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
		},
	},
	session: {
		expiresIn: 60 * 60 * 24 * 30, // 30 days
		updateAge: 60 * 60 * 24, // Refresh active sessions every 24 hours
	},
	emailAndPassword: {
		enabled: true,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }) => {
			// TODO: Wire up transactional email provider (e.g. Resend / Postmark) to send reset password emails
			if (process.env.NODE_ENV !== "production") {
				console.info(`[auth] Password reset link for ${user.email}: ${url}`);
				return;
			}
			console.warn(
				`[auth] Password reset requested for ${user.email}, but no transactional email provider is configured yet.`,
			);
		},
	},
	socialProviders: {
		google: {
			clientId: getGoogleClientId(),
			clientSecret: getGoogleClientSecret(),
		},
	},
	account: {
		accountLinking: {
			enabled: true,
			trustedProviders: ["google"],
		},
	},
	user: {
		deleteUser: {
			enabled: true,
			beforeDelete: async (user) => {
				if ((user as { role?: string }).role === "admin") {
					throw new APIError("FORBIDDEN", {
						message: "Admin accounts cannot be self-deleted.",
					});
				}
			},
		},
		additionalFields: {
			role: {
				type: "string",
				required: true,
				defaultValue: "client",
				input: false,
			},
			firstName: {
				type: "string",
				required: false,
			},
			lastName: {
				type: "string",
				required: false,
			},
			hasCompletedOnboarding: {
				type: "boolean",
				required: false,
				defaultValue: false,
			},
			preferredLocale: {
				type: "string",
				required: false,
				input: false,
			},
		},
	},
	plugins: [tanstackStartCookies()],
});
