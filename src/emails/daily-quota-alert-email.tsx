import { Button, Heading, Hr, Section, Text } from "react-email";
import { EmailLayout, emailStyles } from "./email-layout";

export interface DailyQuotaAlertEmailProps {
	usageDateUtc: string;
	sentCount: number;
	dailyLimit: number;
}

export function getDailyQuotaAlertSubject(
	usageDateUtc: string,
	sentCount: number,
	dailyLimit: number,
): string {
	return `[PickItWell] Daily email quota alert: ${sentCount}/${dailyLimit} (${usageDateUtc} UTC)`;
}

export function DailyQuotaAlertEmail({
	usageDateUtc,
	sentCount,
	dailyLimit,
}: DailyQuotaAlertEmailProps) {
	const remainingBuffer = Math.max(0, dailyLimit - sentCount);

	return (
		<EmailLayout
			locale="en"
			preview={`PickItWell sent ${sentCount} of ${dailyLimit} daily emails on ${usageDateUtc} UTC.`}
		>
			<Heading as="h1" style={emailStyles.heading}>
				Daily email quota alert
			</Heading>

			<Text style={emailStyles.paragraph}>
				PickItWell outbound transactional volume has reached the 70-email
				warning threshold for today.
			</Text>

			<Section style={emailStyles.noticeBox}>
				<Text style={{ ...emailStyles.paragraph, margin: "0 0 6px 0" }}>
					<strong>UTC date:</strong> {usageDateUtc}
				</Text>
				<Text style={{ ...emailStyles.paragraph, margin: "0 0 6px 0" }}>
					<strong>Sent today:</strong> {sentCount} / {dailyLimit}
				</Text>
				<Text style={{ ...emailStyles.paragraph, margin: "0" }}>
					<strong>Remaining buffer:</strong> {remainingBuffer} emails
				</Text>
			</Section>

			<Text style={emailStyles.paragraph}>
				Sends between 70 and {dailyLimit} are not hard-blocked so active
				password resets continue uninterrupted. Inspect recent traffic in Resend
				to verify normal usage or upgrade to Resend Pro if sustained volume
				exceeds {dailyLimit}/day.
			</Text>

			<Section style={emailStyles.buttonSection}>
				<Button href="https://resend.com/emails" style={emailStyles.button}>
					Open Resend Emails
				</Button>
			</Section>

			<Hr style={emailStyles.hr} />

			<Text style={{ ...emailStyles.mutedParagraph, margin: "0" }}>
				This alert is sent at most once per UTC calendar day from{" "}
				<code>email_daily_usage</code>.
			</Text>
		</EmailLayout>
	);
}

DailyQuotaAlertEmail.PreviewProps = {
	usageDateUtc: "2026-12-13",
	sentCount: 70,
	dailyLimit: 100,
} satisfies DailyQuotaAlertEmailProps;

export default DailyQuotaAlertEmail;
