# 0007. Transactional Email via Resend API and Zoho Mail Split

Status: accepted

## Context

PickItWell runs on Railway Hobby (which blocks outbound SMTP ports) and uses Zoho Mail EU for human mailboxes (`admin@pickitwell.ro`, `gabriela@pickitwell.ro`, `hello@pickitwell.ro`, `no-reply@pickitwell.ro`, and `dmarc@pickitwell.ro`), while Zoho's Terms of Service prohibit automated transactional sending. At the same time, `/forgot-password` needed automated password reset delivery, Resend's free tier is capped at 100 emails/day, and repeated bounces, spam complaints, or unthrottled reset requests could exhaust the daily quota and harm domain reputation.

## Decision

1. **Split human mail from application transactional email**:
   - Human mailboxes and replies remain on Zoho Mail EU (`hello@pickitwell.ro`).
   - All automated outbound application emails use the Resend HTTPS API (`eu-west-1`) via a single gateway (`src/lib/email.server.ts`) enforcing `From: PickItWell <no-reply@pickitwell.ro>` and `Reply-To: hello@pickitwell.ro`, with Outlook-safe React Email templates (`src/emails/`) rendered to both HTML and plain text, idempotency keys, and bounded retries only for transient server/per-second rate errors.

2. **Protect the 100/day free-tier quota and domain reputation in PostgreSQL**:
   - **Daily quota tracking & early warning**: `email_daily_usage` atomically counts outbound sends per UTC calendar day and triggers at most one alert email per UTC day to `admin@pickitwell.ro` once volume reaches 70 sends, without hard-blocking sends between 70 and 100.
   - **Local bounce/complaint suppression**: `POST /api/webhooks/resend` verifies Svix signatures via `resend.webhooks.verify()` and records `email.bounced` and `email.complained` recipients in `email_suppressions`, which `sendEmail()` checks before sending.
   - **Persistent rate limits & per-email cooldown**: Better Auth rate limiting uses PostgreSQL (`storage: "database"` in `rate_limit`) with tighter IP limits on `/sign-up/*` (5 / 15 min) and `/request-password-reset` (3 / 15 min), paired with a 2-minute atomic per-email cooldown in `email_send_cooldowns`.

## Consequences

- No SMTP credentials or Zoho automation exist anywhere in application code or runtime dependencies, and local development without `RESEND_API_KEY` logs email payloads safely to the console.
- `RESEND_WEBHOOK_SECRET` is validated on webhook requests rather than at server boot so the route can deploy before registering the webhook in Resend.
- Upgrading from Resend Free (100/day) to Resend Pro removes the daily cap cleanly without application architecture changes (only raising or removing `DAILY_QUOTA_ALERT_THRESHOLD` / `DAILY_QUOTA_LIMIT` when desired).
