import { Button, Heading, Hr, Link, Section, Text } from "react-email";
import { EmailLayout, type EmailLocale, emailStyles } from "./email-layout";

export interface ResetPasswordEmailProps {
	locale: EmailLocale;
	resetUrl: string;
	recipientName?: string | null;
}

const RESET_PASSWORD_COPY: Record<
	EmailLocale,
	{
		subject: string;
		preview: string;
		heading: string;
		greetingNamed: (name: string) => string;
		greetingFallback: string;
		intro: string;
		cta: string;
		expiry: string;
		ignore: string;
		fallbackLabel: string;
	}
> = {
	ro: {
		subject: "Resetează parola contului PickItWell",
		preview:
			"Folosește acest link pentru a-ți seta o parolă nouă pe PickItWell.",
		heading: "Resetare parolă",
		greetingNamed: (name: string) => `Salut, ${name},`,
		greetingFallback: "Salut,",
		intro:
			"Am primit o cerere de resetare a parolei pentru contul tău PickItWell. Apasă butonul de mai jos pentru a alege o parolă nouă.",
		cta: "Resetează parola",
		expiry: "Acest link este valabil timp de 1 oră.",
		ignore:
			"Dacă nu ai solicitat resetarea parolei, poți ignora în siguranță acest e-mail — parola ta actuală rămâne neschimbată.",
		fallbackLabel:
			"Dacă butonul nu funcționează, copiază și lipește acest link în browser:",
	},
	en: {
		subject: "Reset your PickItWell password",
		preview:
			"Use this link to choose a new password for your PickItWell account.",
		heading: "Reset your password",
		greetingNamed: (name: string) => `Hi ${name},`,
		greetingFallback: "Hi,",
		intro:
			"We received a request to reset the password for your PickItWell account. Click the button below to choose a new password.",
		cta: "Reset password",
		expiry: "This link is valid for 1 hour.",
		ignore:
			"If you didn't request a password reset, you can safely ignore this email — your current password will stay unchanged.",
		fallbackLabel:
			"If the button doesn't work, copy and paste this link into your browser:",
	},
};

export function getResetPasswordSubject(locale: EmailLocale): string {
	return RESET_PASSWORD_COPY[locale].subject;
}

export function ResetPasswordEmail({
	locale,
	resetUrl,
	recipientName,
}: ResetPasswordEmailProps) {
	const copy = RESET_PASSWORD_COPY[locale];
	const trimmedName = recipientName?.trim();
	const greeting = trimmedName
		? copy.greetingNamed(trimmedName)
		: copy.greetingFallback;

	return (
		<EmailLayout locale={locale} preview={copy.preview}>
			<Heading as="h1" style={emailStyles.heading}>
				{copy.heading}
			</Heading>

			<Text style={emailStyles.paragraph}>{greeting}</Text>

			<Text style={emailStyles.paragraph}>{copy.intro}</Text>

			<Section style={emailStyles.buttonSection}>
				<Button href={resetUrl} style={emailStyles.button}>
					{copy.cta}
				</Button>
			</Section>

			<Section style={emailStyles.noticeBox}>
				<Text style={{ ...emailStyles.mutedParagraph, margin: "0 0 6px 0" }}>
					{copy.expiry}
				</Text>
				<Text style={{ ...emailStyles.mutedParagraph, margin: "0" }}>
					{copy.ignore}
				</Text>
			</Section>

			<Hr style={emailStyles.hr} />

			<Text style={{ ...emailStyles.mutedParagraph, margin: "0 0 6px 0" }}>
				{copy.fallbackLabel}
			</Text>
			<Text style={{ ...emailStyles.mutedParagraph, margin: "0" }}>
				<Link href={resetUrl} style={emailStyles.breakAllLink}>
					{resetUrl}
				</Link>
			</Text>
		</EmailLayout>
	);
}

ResetPasswordEmail.PreviewProps = {
	locale: "ro",
	recipientName: "Gabriela",
	resetUrl:
		"https://pickitwell.ro/api/auth/reset-password/example-token?callbackURL=%2Freset-password",
} satisfies ResetPasswordEmailProps;

export default ResetPasswordEmail;
