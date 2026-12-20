import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { createElement } from "react";
import { authErrorOptions } from "#/lib/auth-errors";
import { CLIENT_IP_HEADERS } from "#/lib/client-ip";
import { claimEmailSendCooldown, sendEmail } from "#/lib/email.server";
import { type AppLocale, isAppLocale, LOCALE_COOKIE_NAME } from "#/lib/i18n";
import { maskEmail } from "#/lib/mask-email";
import { profileFieldHooks } from "#/lib/profile-fields";
import { toLoggableError } from "#/lib/server-error";
import {
	getBetterAuthSecret,
	getBetterAuthUrl,
	getGoogleClientId,
	getGoogleClientSecret,
} from "#/utils/safe-envs";
import { db } from "@/db/index";
import {
	getResetPasswordSubject,
	ResetPasswordEmail,
} from "@/emails/reset-password-email";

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

function resolveResetPasswordLocale(
	user: { preferredLocale?: unknown },
	request?: Request,
): AppLocale {
	if (isAppLocale(user.preferredLocale)) {
		return user.preferredLocale;
	}
	const cookieHeader = request?.headers.get("cookie");
	if (cookieHeader) {
		const prefix = `${LOCALE_COOKIE_NAME}=`;
		for (const part of cookieHeader.split(";")) {
			const trimmed = part.trim();
			if (trimmed.startsWith(prefix)) {
				try {
					const rawLocale = decodeURIComponent(trimmed.slice(prefix.length));
					if (isAppLocale(rawLocale)) {
						return rawLocale;
					}
				} catch {
					// Ignore malformed cookie values
				}
			}
		}
	}
	return "ro";
}

export const auth = betterAuth({
	...authErrorOptions,
	database: drizzleAdapter(db, { provider: "pg" }),
	baseURL: getBetterAuthUrl(),
	secret: getBetterAuthSecret(),
	trustedOrigins: getTrustedOrigins(),
	rateLimit: {
		enabled: process.env.NODE_ENV === "production",
		storage: "database",
		window: 60,
		max: 60,
		customRules: {
			"/sign-in/*": {
				window: 60,
				max: 10,
			},
			"/sign-up/*": {
				window: 900,
				max: 5,
			},
			"/request-password-reset": {
				window: 900,
				max: 3,
			},
		},
	},
	advanced: {
		ipAddress: {
			// Railway sets x-real-ip; pickitwell.ro is DNS-only in Cloudflare (ADR 0009).
			// Update CLIENT_IP_HEADERS if the domain is ever proxied through Cloudflare.
			ipAddressHeaders: CLIENT_IP_HEADERS,
		},
	},
	session: {
		expiresIn: 60 * 60 * 24 * 30, // 30 days
		updateAge: 60 * 60 * 24, // Refresh active sessions every 24 hours
		cookieCache: {
			enabled: true,
			maxAge: 60 * 5, // 5-minute HMAC-signed cookie cache to avoid session DB hits
		},
	},
	emailAndPassword: {
		enabled: true,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url, token }, request) => {
			const allowed = await claimEmailSendCooldown(
				user.email,
				"password_reset",
				120,
			);
			if (!allowed) {
				console.info(
					`[auth] Skipping password reset email for ${maskEmail(user.email)}: cooldown active`,
				);
				return;
			}

			const typedUser = user as {
				preferredLocale?: unknown;
				firstName?: string | null;
			};
			const locale = resolveResetPasswordLocale(typedUser, request);
			const recipientName =
				typedUser.firstName?.trim() || user.name?.trim() || null;

			void sendEmail({
				to: user.email,
				subject: getResetPasswordSubject(locale),
				react: createElement(ResetPasswordEmail, {
					locale,
					resetUrl: url,
					recipientName,
				}),
				idempotencyKey: `password-reset/${user.id}/${token}`,
			}).catch((error) => {
				console.error(
					`[auth] Unexpected error sending password reset email to ${maskEmail(user.email)}:`,
					toLoggableError(error),
				);
			});
		},
	},
	socialProviders: {
		google: {
			clientId: getGoogleClientId(),
			clientSecret: getGoogleClientSecret(),
		},
	},
	account: {
		encryptOAuthTokens: true,
		accountLinking: {
			enabled: true,
			trustedProviders: ["google"],
		},
	},
	databaseHooks: {
		user: profileFieldHooks,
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
