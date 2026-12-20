import { and, eq, isNull, sql } from "drizzle-orm";
import { createElement, type ReactElement } from "react";
import { render } from "react-email";
import { type ErrorResponse, Resend } from "resend";
import { maskEmail } from "#/lib/mask-email";
import { toLoggableError } from "#/lib/server-error";
import { getResendApiKey } from "#/utils/safe-envs";
import {
	emailDailyUsage,
	emailSendCooldowns,
	emailSuppressions,
} from "@/db/app-schema";
import { db } from "@/db/index";
import {
	DailyQuotaAlertEmail,
	getDailyQuotaAlertSubject,
} from "@/emails/daily-quota-alert-email";

export const EMAIL_FROM = "PickItWell <no-reply@pickitwell.ro>";
export const EMAIL_REPLY_TO = "hello@pickitwell.ro";
export const ADMIN_ALERT_EMAIL = "admin@pickitwell.ro";
export const DAILY_QUOTA_ALERT_THRESHOLD = 70;
export const DAILY_QUOTA_LIMIT = 100;

const RETRY_DELAYS_MS = [1000, 2000] as const;

const NON_RETRYABLE_STATUS_CODES = new Set([400, 401, 403, 404, 409, 422]);
const NON_RETRYABLE_ERROR_NAMES = new Set<string>([
	"daily_quota_exceeded",
	"monthly_quota_exceeded",
	"validation_error",
	"invalid_idempotency_key",
	"invalid_idempotent_request",
	"missing_api_key",
	"restricted_api_key",
	"invalid_api_key",
	"invalid_from_address",
	"invalid_parameter",
	"missing_required_field",
	"invalid_attachment",
	"invalid_region",
	"invalid_access",
	"not_found",
	"method_not_allowed",
	"security_error",
]);
const RETRYABLE_ERROR_NAMES = new Set<string>([
	"api_error",
	"application_error",
	"internal_server_error",
	"rate_limit_exceeded",
]);

let cachedResendClient: { apiKey: string; client: Resend } | null = null;

function getResendClient(apiKey: string): Resend {
	if (!cachedResendClient || cachedResendClient.apiKey !== apiKey) {
		cachedResendClient = { apiKey, client: new Resend(apiKey) };
	}
	return cachedResendClient.client;
}

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

export async function isEmailSuppressed(email: string) {
	const normalizedEmail = normalizeEmail(email);
	const [suppression] = await db
		.select({
			email: emailSuppressions.email,
			reason: emailSuppressions.reason,
			resendEmailId: emailSuppressions.resendEmailId,
			details: emailSuppressions.details,
		})
		.from(emailSuppressions)
		.where(eq(emailSuppressions.email, normalizedEmail))
		.limit(1);

	return suppression ?? null;
}

export async function claimEmailSendCooldown(
	email: string,
	kind: string,
	cooldownSeconds: number,
): Promise<boolean> {
	const normalizedEmail = normalizeEmail(email);
	const rows = await db
		.insert(emailSendCooldowns)
		.values({
			email: normalizedEmail,
			kind,
			lastSentAt: sql`NOW()`,
		})
		.onConflictDoUpdate({
			target: [emailSendCooldowns.email, emailSendCooldowns.kind],
			set: {
				lastSentAt: sql`NOW()`,
			},
			setWhere: sql`${emailSendCooldowns.lastSentAt} <= NOW() - (${cooldownSeconds} * INTERVAL '1 second')`,
		})
		.returning({ email: emailSendCooldowns.email });

	return rows.length > 0;
}

function isRetryableResendError(error: ErrorResponse): boolean {
	const errorName = String(error.name);
	if (NON_RETRYABLE_ERROR_NAMES.has(errorName)) {
		return false;
	}
	if (
		error.statusCode !== null &&
		NON_RETRYABLE_STATUS_CODES.has(error.statusCode)
	) {
		return false;
	}
	if (RETRYABLE_ERROR_NAMES.has(errorName)) {
		return true;
	}
	return error.statusCode !== null && error.statusCode >= 500;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function recordDailyUsageAndMaybeAlert(isQuotaAlert?: boolean) {
	try {
		const [usage] = await db
			.insert(emailDailyUsage)
			.values({
				usageDate: sql`(NOW() AT TIME ZONE 'UTC')::date`,
				sentCount: 1,
			})
			.onConflictDoUpdate({
				target: emailDailyUsage.usageDate,
				set: {
					sentCount: sql`${emailDailyUsage.sentCount} + 1`,
					updatedAt: sql`NOW()`,
				},
			})
			.returning({
				usageDate: emailDailyUsage.usageDate,
				sentCount: emailDailyUsage.sentCount,
				alertSentAt: emailDailyUsage.alertSentAt,
			});

		if (
			!isQuotaAlert &&
			usage &&
			usage.sentCount >= DAILY_QUOTA_ALERT_THRESHOLD &&
			usage.alertSentAt === null
		) {
			const claimed = await db
				.update(emailDailyUsage)
				.set({
					alertSentAt: sql`NOW()`,
					updatedAt: sql`NOW()`,
				})
				.where(
					and(
						eq(emailDailyUsage.usageDate, usage.usageDate),
						isNull(emailDailyUsage.alertSentAt),
					),
				)
				.returning({ usageDate: emailDailyUsage.usageDate });

			if (claimed.length > 0) {
				void sendEmail({
					to: ADMIN_ALERT_EMAIL,
					subject: getDailyQuotaAlertSubject(
						usage.usageDate,
						usage.sentCount,
						DAILY_QUOTA_LIMIT,
					),
					react: createElement(DailyQuotaAlertEmail, {
						usageDateUtc: usage.usageDate,
						sentCount: usage.sentCount,
						dailyLimit: DAILY_QUOTA_LIMIT,
					}),
					idempotencyKey: `quota-alert/${usage.usageDate}`,
					isQuotaAlert: true,
					bypassSuppression: true,
				}).catch((err) => {
					console.error(
						"[email] Failed to send daily quota alert:",
						toLoggableError(err),
					);
				});
			}
		}
	} catch (error) {
		console.error(
			"[email] Failed to record daily email usage:",
			toLoggableError(error),
		);
	}
}

type SendEmailContent =
	| {
			react: ReactElement;
			html?: never;
			text?: never;
	  }
	| {
			react?: never;
			html: string;
			text: string;
	  };

export type SendEmailOptions = SendEmailContent & {
	to: string;
	subject: string;
	idempotencyKey?: string;
	bypassSuppression?: boolean;
	isQuotaAlert?: boolean;
};

export type SendEmailResult =
	| { status: "sent"; id: string }
	| { status: "dev_logged" }
	| { status: "skipped"; reason: "bounced" | "complained" }
	| { status: "failed"; error: string };

/**
 * Single outbound transactional email gateway enforcing brand headers,
 * bounce/complaint suppression, bounded retries, and daily quota tracking.
 */
export async function sendEmail(
	opts: SendEmailOptions,
): Promise<SendEmailResult> {
	const normalizedTo = normalizeEmail(opts.to);

	if (!opts.bypassSuppression) {
		const suppression = await isEmailSuppressed(normalizedTo);
		if (suppression) {
			console.warn(
				`[email] Skipping send to suppressed recipient ${maskEmail(normalizedTo)} (reason: ${suppression.reason})`,
			);
			return { status: "skipped", reason: suppression.reason };
		}
	}

	const html = opts.react ? await render(opts.react) : opts.html;
	const text = opts.react
		? await render(opts.react, { plainText: true })
		: opts.text;

	const apiKey = getResendApiKey();
	if (!apiKey) {
		if (process.env.NODE_ENV === "production") {
			console.error("[email] RESEND_API_KEY is not configured");
			return { status: "failed", error: "RESEND_API_KEY is not configured" };
		}
		console.info(
			`[email:dev] To: ${normalizedTo} | From: ${EMAIL_FROM} | Reply-To: ${EMAIL_REPLY_TO} | Subject: ${opts.subject}${opts.idempotencyKey ? ` | Idempotency-Key: ${opts.idempotencyKey}` : ""}\n${text}`,
		);
		return { status: "dev_logged" };
	}

	const resend = getResendClient(apiKey);
	const requestOptions = opts.idempotencyKey
		? { idempotencyKey: opts.idempotencyKey }
		: undefined;

	let lastErrorMessage = "Unknown Resend error";

	for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
		try {
			const { data, error } = await resend.emails.send(
				{
					from: EMAIL_FROM,
					replyTo: EMAIL_REPLY_TO,
					to: [normalizedTo],
					subject: opts.subject,
					html,
					text,
				},
				requestOptions,
			);

			if (!error && data) {
				await recordDailyUsageAndMaybeAlert(opts.isQuotaAlert);
				return { status: "sent", id: data.id };
			}

			if (error) {
				lastErrorMessage = `${error.name}: ${error.message}`;
				const canRetry =
					attempt < RETRY_DELAYS_MS.length && isRetryableResendError(error);
				if (!canRetry) {
					console.error(
						`[email] Resend send failed for ${maskEmail(normalizedTo)} (${lastErrorMessage})`,
					);
					return { status: "failed", error: lastErrorMessage };
				}
				console.warn(
					`[email] Transient Resend error for ${maskEmail(normalizedTo)} (${lastErrorMessage}), retrying in ${RETRY_DELAYS_MS[attempt]}ms`,
				);
			}
		} catch (error) {
			lastErrorMessage =
				error instanceof Error ? error.message : "Unexpected network error";
			if (attempt >= RETRY_DELAYS_MS.length) {
				console.error(
					`[email] Resend send threw for ${maskEmail(normalizedTo)} (${lastErrorMessage})`,
				);
				return { status: "failed", error: lastErrorMessage };
			}
			console.warn(
				`[email] Resend network error for ${maskEmail(normalizedTo)} (${lastErrorMessage}), retrying in ${RETRY_DELAYS_MS[attempt]}ms`,
			);
		}

		const delayMs = RETRY_DELAYS_MS[attempt];
		if (delayMs !== undefined) {
			await sleep(delayMs);
		}
	}

	return { status: "failed", error: lastErrorMessage };
}
