import type { CSSProperties, ReactNode } from "react";
import {
	Body,
	Container,
	Head,
	Html,
	Img,
	Link,
	Preview,
	Section,
	Text,
} from "react-email";

export type EmailLocale = "ro" | "en";

export const emailColors = {
	outerBg: "#FAF8F5",
	cardBg: "#FFFFFF",
	cardBorder: "#EAE4D7",
	forest: "#1B4332",
	cream: "#FCE8C6",
	bodyText: "#1B3328",
	mutedText: "#5C665E",
	noticeBg: "#FAF8F5",
	linkText: "#1B4332",
} as const;

const FONT_FAMILY =
	'-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const emailStyles = {
	body: {
		backgroundColor: emailColors.outerBg,
		color: emailColors.bodyText,
		fontFamily: FONT_FAMILY,
		margin: "0",
		padding: "32px 16px",
	} satisfies CSSProperties,
	container: {
		maxWidth: "560px",
		margin: "0 auto",
	} satisfies CSSProperties,
	headerSection: {
		padding: "0 0 20px 0",
		textAlign: "center" as const,
	} satisfies CSSProperties,
	logo: {
		display: "block",
		margin: "0 auto",
		border: "0",
		outline: "none",
		textDecoration: "none",
	} satisfies CSSProperties,
	card: {
		backgroundColor: emailColors.cardBg,
		border: `1px solid ${emailColors.cardBorder}`,
		borderRadius: "16px",
		padding: "32px 28px",
	} satisfies CSSProperties,
	heading: {
		color: emailColors.bodyText,
		fontFamily: FONT_FAMILY,
		fontSize: "22px",
		fontWeight: "700",
		lineHeight: "28px",
		margin: "0 0 16px 0",
	} satisfies CSSProperties,
	paragraph: {
		color: emailColors.bodyText,
		fontFamily: FONT_FAMILY,
		fontSize: "15px",
		lineHeight: "24px",
		margin: "0 0 16px 0",
	} satisfies CSSProperties,
	mutedParagraph: {
		color: emailColors.mutedText,
		fontFamily: FONT_FAMILY,
		fontSize: "13px",
		lineHeight: "20px",
		margin: "0 0 12px 0",
	} satisfies CSSProperties,
	buttonSection: {
		padding: "8px 0 24px 0",
		textAlign: "center" as const,
	} satisfies CSSProperties,
	button: {
		backgroundColor: emailColors.forest,
		borderRadius: "10px",
		boxSizing: "border-box" as const,
		color: emailColors.cream,
		display: "inline-block",
		fontFamily: FONT_FAMILY,
		fontSize: "15px",
		fontWeight: "700",
		lineHeight: "20px",
		padding: "14px 24px",
		textAlign: "center" as const,
		textDecoration: "none",
	} satisfies CSSProperties,
	noticeBox: {
		backgroundColor: emailColors.noticeBg,
		border: `1px solid ${emailColors.cardBorder}`,
		borderRadius: "10px",
		padding: "14px 16px",
		margin: "0 0 16px 0",
	} satisfies CSSProperties,
	hr: {
		borderColor: emailColors.cardBorder,
		borderStyle: "solid",
		borderWidth: "1px 0 0 0",
		margin: "20px 0",
	} satisfies CSSProperties,
	link: {
		color: emailColors.linkText,
		textDecoration: "underline",
	} satisfies CSSProperties,
	breakAllLink: {
		color: emailColors.linkText,
		fontSize: "12px",
		lineHeight: "18px",
		textDecoration: "underline",
		wordBreak: "break-all" as const,
	} satisfies CSSProperties,
	footerSection: {
		padding: "20px 8px 0 8px",
		textAlign: "center" as const,
	} satisfies CSSProperties,
	footerText: {
		color: emailColors.mutedText,
		fontFamily: FONT_FAMILY,
		fontSize: "12px",
		lineHeight: "18px",
		margin: "0 0 6px 0",
	} satisfies CSSProperties,
};

interface EmailLayoutProps {
	locale: EmailLocale;
	preview: string;
	children: ReactNode;
}

const FOOTER_COPY: Record<
	EmailLocale,
	{
		questions: string;
		visit: string;
	}
> = {
	ro: {
		questions: "Ai întrebări? Răspunde la acest e-mail sau scrie-ne la",
		visit: "PickItWell · Etichete alimentare clare",
	},
	en: {
		questions: "Questions? Reply to this email or write to us at",
		visit: "PickItWell · Clear food labels",
	},
};

export function EmailLayout({ locale, preview, children }: EmailLayoutProps) {
	const footerCopy = FOOTER_COPY[locale];

	return (
		<Html lang={locale} dir="ltr">
			<Head />
			<Body style={emailStyles.body}>
				<Preview>{preview}</Preview>
				<Container style={emailStyles.container}>
					<Section style={emailStyles.headerSection}>
						<Link
							href="https://pickitwell.ro"
							style={{ textDecoration: "none" }}
						>
							<Img
								src="https://pickitwell.ro/pickitwell-logo.png"
								alt="PickItWell"
								width={140}
								height={78}
								style={emailStyles.logo}
							/>
						</Link>
					</Section>

					<Section style={emailStyles.card}>{children}</Section>

					<Section style={emailStyles.footerSection}>
						<Text style={emailStyles.footerText}>
							{footerCopy.questions}{" "}
							<Link href="mailto:hello@pickitwell.ro" style={emailStyles.link}>
								hello@pickitwell.ro
							</Link>
						</Text>
						<Text style={emailStyles.footerText}>
							<Link href="https://pickitwell.ro" style={emailStyles.link}>
								pickitwell.ro
							</Link>{" "}
							· {footerCopy.visit}
						</Text>
					</Section>
				</Container>
			</Body>
		</Html>
	);
}
