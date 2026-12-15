import { useForm } from "@tanstack/react-form";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { useRef, useState } from "react";
import {
	AuthEmailField,
	AuthSubmitButton,
	authValidationLogic,
	focusFirstInvalidField,
	useAuthErrorAnnouncer,
	validateEmail,
} from "#/components/auth/auth-fields";
import { AuthShell } from "#/components/auth/auth-shell";
import { Button } from "#/components/ui/button";
import { authClient } from "#/lib/auth-client";
import { requestReset } from "#/lib/request-reset";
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
	const formRef = useRef<HTMLFormElement>(null);
	const [isSubmitted, setIsSubmitted] = useState(false);
	const [hasRequestError, setHasRequestError] = useState(false);
	const { announceError, clearAnnouncement, liveRegion } =
		useAuthErrorAnnouncer();

	const form = useForm({
		defaultValues: {
			email: "",
		},
		validationLogic: authValidationLogic,
		onSubmitInvalid: () => {
			clearAnnouncement();
			setHasRequestError(false);
			focusFirstInvalidField(formRef.current);
		},
		onSubmit: async ({ value }) => {
			clearAnnouncement();
			setHasRequestError(false);
			const accepted = await requestReset(
				value.email.trim(),
				`${window.location.origin}/reset-password`,
				authClient.requestPasswordReset,
			);
			if (accepted) {
				setIsSubmitted(true);
			} else {
				setHasRequestError(true);
			}
		},
	});

	return (
		<AuthShell
			title={m.auth_forgot_title()}
			subtitle={isSubmitted ? undefined : m.auth_forgot_subtitle()}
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
			{isSubmitted ? (
				<output aria-live="polite" className="block space-y-4 text-center">
					<div className="mx-auto w-12 h-12 rounded-2xl bg-accent text-accent-foreground flex items-center justify-center">
						<MailCheck className="w-6 h-6" aria-hidden="true" />
					</div>
					<div className="space-y-1.5">
						<h2 className="text-lg font-extrabold text-foreground">
							{m.auth_forgot_sent_title()}
						</h2>
						<p className="text-sm text-muted-foreground leading-relaxed text-pretty">
							{m.auth_forgot_sent_body()}
						</p>
					</div>
					<div className="pt-2 flex flex-col gap-2.5">
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								setIsSubmitted(false);
								form.reset();
							}}
							className="w-full h-auto min-h-11 px-4 py-2.5 rounded-xl bg-background border-border text-sm font-bold text-foreground hover:bg-muted hover:text-foreground shadow-none"
						>
							{m.auth_forgot_try_another()}
						</Button>
					</div>
				</output>
			) : (
				<div className="space-y-4">
					<form
						ref={formRef}
						noValidate
						onSubmit={(e) => {
							e.preventDefault();
							e.stopPropagation();
							form.handleSubmit();
						}}
						className="space-y-2.5"
					>
						{liveRegion}

						<form.Field
							name="email"
							validators={{
								onDynamic: ({ value }) => validateEmail(value),
							}}
						>
							{(field) => (
								<AuthEmailField
									field={field}
									id="forgot-email"
									label={m.auth_email_label()}
									autoComplete="username"
									enterKeyHint="done"
									onBlurError={announceError}
									onErrorCleared={clearAnnouncement}
								/>
							)}
						</form.Field>

						{hasRequestError && (
							<p role="alert" className="text-sm text-danger-foreground">
								{m.auth_forgot_failed()}
							</p>
						)}

						<form.Subscribe selector={(state) => state.isSubmitting}>
							{(isSubmitting) => (
								<AuthSubmitButton
									isSubmitting={isSubmitting}
									idleLabel={m.auth_forgot_submit()}
									submittingLabel={m.auth_forgot_submitting()}
								/>
							)}
						</form.Subscribe>
					</form>

					<div className="rounded-xl border border-border bg-background px-4 py-3 text-center text-xs text-muted-foreground space-y-1.5">
						<p>{m.auth_forgot_manual_google_hint()}</p>
						<Link
							to="/login"
							className="inline-block font-bold text-brand-link hover:underline underline-offset-4"
						>
							{m.auth_forgot_manual_google_cta()}
						</Link>
					</div>
				</div>
			)}
		</AuthShell>
	);
}
