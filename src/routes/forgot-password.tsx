import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { AuthShell } from "#/components/auth/auth-shell";
import { SUPPORT_EMAIL } from "#/components/landing/landing-data";
import { Button } from "#/components/ui/button";
import { buildSeoHead } from "#/lib/seo";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/forgot-password")({
	head: () =>
		buildSeoHead({
			title: m.auth_forgot_meta_title(),
			noindex: true,
		}),
	component: ForgotPassword,
});

function ForgotPassword() {
	const mailtoHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
		m.auth_forgot_manual_email_subject(),
	)}`;

	return (
		<AuthShell
			title={m.auth_forgot_title()}
			subtitle={m.auth_forgot_manual_subtitle()}
			showSocialAuth={false}
			footer={
				<>
					{m.auth_forgot_remember()}{" "}
					<Link
						to="/login"
						className="font-bold text-brand-link hover:underline underline-offset-4"
					>
						{m.auth_forgot_back_to_login()}
					</Link>
				</>
			}
		>
			<div className="space-y-4 text-center">
				<div className="mx-auto w-12 h-12 rounded-2xl bg-accent text-accent-foreground flex items-center justify-center">
					<Mail className="w-6 h-6" aria-hidden="true" />
				</div>

				<div className="space-y-1.5">
					<h2 className="text-lg font-extrabold text-foreground">
						{m.auth_forgot_manual_card_title()}
					</h2>
					<p className="text-sm text-muted-foreground leading-relaxed text-pretty">
						{m.auth_forgot_manual_card_body()}
					</p>
				</div>

				<Button
					asChild
					className="w-full h-auto min-h-12 px-5 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-sm sm:text-[15px] shadow-sm"
				>
					<a href={mailtoHref}>
						<Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
						<span>
							{m.auth_forgot_manual_email_cta({ email: SUPPORT_EMAIL })}
						</span>
					</a>
				</Button>

				<div className="rounded-xl border border-border bg-background px-4 py-3 text-xs text-muted-foreground space-y-1.5">
					<p>{m.auth_forgot_manual_google_hint()}</p>
					<Link
						to="/login"
						className="inline-block font-bold text-brand-link hover:underline underline-offset-4"
					>
						{m.auth_forgot_manual_google_cta()}
					</Link>
				</div>
			</div>
		</AuthShell>
	);
}
