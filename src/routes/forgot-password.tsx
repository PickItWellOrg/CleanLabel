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
						className="font-bold text-[#1B4332] dark:text-emerald-300 hover:underline underline-offset-4"
					>
						{m.auth_forgot_back_to_login()}
					</Link>
				</>
			}
		>
			<div className="space-y-4 text-center">
				<div className="mx-auto w-12 h-12 rounded-2xl bg-[#E3EDE7] dark:bg-[#1E3A2C] text-[#1B4332] dark:text-[#CBE3D4] flex items-center justify-center">
					<Mail className="w-6 h-6" aria-hidden="true" />
				</div>

				<div className="space-y-1.5">
					<h2 className="text-lg font-extrabold text-[#1B3328] dark:text-[#EDF2EE]">
						{m.auth_forgot_manual_card_title()}
					</h2>
					<p className="text-sm text-[#5C665E] dark:text-[#9AA89E] leading-relaxed text-pretty">
						{m.auth_forgot_manual_card_body()}
					</p>
				</div>

				<Button
					asChild
					className="w-full h-auto min-h-12 px-5 py-3 rounded-xl bg-[#1B4332] text-[#FCE8C6] hover:bg-[#245540] dark:bg-[#CBE3D4] dark:text-[#12241B] dark:hover:bg-[#DCECE2] font-bold text-sm sm:text-[15px] shadow-sm"
				>
					<a href={mailtoHref}>
						<Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
						<span>
							{m.auth_forgot_manual_email_cta({ email: SUPPORT_EMAIL })}
						</span>
					</a>
				</Button>

				<div className="rounded-xl border border-[#EAE4D7] dark:border-[#24362D] bg-[#FAF8F5] dark:bg-[#121D17] px-4 py-3 text-xs text-[#5C665E] dark:text-[#9AA89E] space-y-1.5">
					<p>{m.auth_forgot_manual_google_hint()}</p>
					<Link
						to="/login"
						className="inline-block font-bold text-[#1B4332] dark:text-emerald-300 hover:underline underline-offset-4"
					>
						{m.auth_forgot_manual_google_cta()}
					</Link>
				</div>
			</div>
		</AuthShell>
	);
}
