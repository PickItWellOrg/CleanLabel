import { createFileRoute } from "@tanstack/react-router";
import { Resend, type WebhookEventPayload } from "resend";
import { normalizeEmail } from "#/lib/email.server";
import { toLoggableError } from "#/lib/server-error";
import { readSvixRequest } from "#/server/svix-request.server";
import { getResendApiKey, getResendWebhookSecret } from "#/utils/safe-envs";
import { emailSuppressions } from "@/db/app-schema";
import { db } from "@/db/index";

async function upsertSuppressions(
	recipients: string[],
	reason: "bounced" | "complained",
	resendEmailId: string,
	details: string | null,
) {
	const uniqueEmails = Array.from(
		new Set(recipients.map(normalizeEmail).filter(Boolean)),
	);
	if (uniqueEmails.length === 0) return;

	const now = new Date();
	await db
		.insert(emailSuppressions)
		.values(
			uniqueEmails.map((email) => ({
				email,
				reason,
				resendEmailId,
				details,
				createdAt: now,
				updatedAt: now,
			})),
		)
		.onConflictDoUpdate({
			target: emailSuppressions.email,
			set: {
				reason,
				resendEmailId,
				details,
				updatedAt: now,
			},
		});
}

export const Route = createFileRoute("/api/webhooks/resend")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const secret = getResendWebhookSecret();

				if (!secret) {
					console.error(
						"[webhook:resend] RESEND_WEBHOOK_SECRET is not configured",
					);
					return new Response("Webhook secret not configured", { status: 500 });
				}

				const svix = await readSvixRequest(request);
				if (svix instanceof Response) {
					return svix;
				}

				let event: WebhookEventPayload;
				try {
					const resend = new Resend(
						getResendApiKey() || "re_webhook_verify_only",
					);
					event = resend.webhooks.verify({
						payload: svix.payload,
						headers: svix.headers,
						webhookSecret: secret,
					});
				} catch (error) {
					console.warn(
						"[webhook:resend] Signature verification failed:",
						error,
					);
					return new Response("Invalid signature", { status: 400 });
				}

				try {
					if (event.type === "email.bounced") {
						const bounceDetails = [
							event.data.bounce?.type,
							event.data.bounce?.subType,
							event.data.bounce?.message,
						]
							.filter(Boolean)
							.join(": ");

						await upsertSuppressions(
							event.data.to,
							"bounced",
							event.data.email_id,
							bounceDetails || null,
						);
					} else if (event.type === "email.complained") {
						await upsertSuppressions(
							event.data.to,
							"complained",
							event.data.email_id,
							null,
						);
					}
				} catch (error) {
					console.error(
						`[webhook:resend] Failed to process ${event.type}:`,
						toLoggableError(error),
					);
					return new Response("Failed to process webhook", { status: 500 });
				}

				return new Response("OK", { status: 200 });
			},
		},
	},
});
