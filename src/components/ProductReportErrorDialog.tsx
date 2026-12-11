import { CheckCircle2, Flag, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Textarea } from "#/components/ui/textarea";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

function validateDetails(value: string): string | undefined {
	return value.trim().length === 0
		? m.report_dialog_details_required()
		: undefined;
}

function validateEmail(value: string): string | undefined {
	const trimmed = value.trim();
	if (trimmed === "") return undefined;
	return z.email().safeParse(trimmed).success
		? undefined
		: m.report_dialog_email_invalid();
}

export function ProductReportErrorDialog({
	open,
	onClose,
	productName,
	productBrand,
	defaultEmail,
}: {
	open: boolean;
	onClose: () => void;
	productName: string;
	productBrand?: string | null;
	defaultEmail?: string | null;
}) {
	const detailsRef = useRef<HTMLTextAreaElement>(null);
	const emailRef = useRef<HTMLInputElement>(null);
	const detailsId = useId();
	const detailsHelpId = useId();
	const detailsErrorId = useId();
	const emailId = useId();
	const emailErrorId = useId();

	const [details, setDetails] = useState("");
	const [email, setEmail] = useState(defaultEmail ?? "");
	const [detailsTouched, setDetailsTouched] = useState(false);
	const [emailTouched, setEmailTouched] = useState(false);
	const [detailsError, setDetailsError] = useState<string | undefined>();
	const [emailError, setEmailError] = useState<string | undefined>();

	useEffect(() => {
		if (open) {
			setEmail((prev) => prev || defaultEmail || "");
		}
	}, [open, defaultEmail]);

	const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		e.stopPropagation();

		const nextDetailsError = validateDetails(details);
		const nextEmailError = validateEmail(email);

		setDetailsTouched(true);
		setEmailTouched(true);
		setDetailsError(nextDetailsError);
		setEmailError(nextEmailError);

		if (nextDetailsError) {
			detailsRef.current?.focus();
			return;
		}
		if (nextEmailError) {
			emailRef.current?.focus();
			return;
		}

		toast.success(m.report_dialog_success());
		setDetails("");
		setDetailsTouched(false);
		setDetailsError(undefined);
		setEmailTouched(false);
		setEmailError(undefined);
		onClose();
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) onClose();
			}}
		>
			<DialogContent
				showCloseButton={false}
				onOpenAutoFocus={(e) => {
					e.preventDefault();
					detailsRef.current?.focus();
				}}
				className="flex flex-col gap-0 p-0 w-[calc(100%-1.5rem)] max-w-lg sm:max-w-lg max-h-[90dvh] rounded-3xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden"
			>
				<DialogHeader className="px-5 py-4 border-b border-border bg-background flex-row items-start justify-between gap-3 text-left shrink-0">
					<div className="flex items-start gap-3 min-w-0">
						<span className="w-9 h-9 rounded-full bg-warning border border-warning-border/70 text-warning-foreground flex items-center justify-center shrink-0">
							<Flag className="w-4 h-4" aria-hidden="true" />
						</span>
						<div className="min-w-0">
							<DialogTitle className="text-base sm:text-lg font-extrabold tracking-tight text-foreground leading-snug">
								{m.report_dialog_title()}
							</DialogTitle>
							<DialogDescription className="text-xs text-muted-foreground mt-0.5">
								{m.report_dialog_subtitle()}
							</DialogDescription>
						</div>
					</div>

					<DialogClose asChild>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label={m.common_close_dialog()}
							className="size-9 rounded-full bg-card border-border text-muted-foreground hover:text-foreground hover:border-ring hover:bg-secondary shrink-0"
						>
							<X className="size-4" aria-hidden="true" />
						</Button>
					</DialogClose>
				</DialogHeader>

				<form
					noValidate
					onSubmit={handleSubmit}
					className="p-5 space-y-4 overflow-y-auto"
				>
					<div className="rounded-xl bg-background border border-border px-3.5 py-2.5">
						<p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
							{m.report_dialog_product_label()}
						</p>
						<p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
							{productBrand ? `${productBrand} — ${productName}` : productName}
						</p>
					</div>

					<div className="space-y-1.5">
						<Label
							htmlFor={detailsId}
							className="block text-xs font-bold uppercase tracking-wider text-muted-foreground leading-normal"
						>
							{m.report_dialog_details_label()}{" "}
							<span aria-hidden="true" className="text-danger-foreground">
								*
							</span>
						</Label>
						<Textarea
							ref={detailsRef}
							id={detailsId}
							name="details"
							rows={4}
							required
							value={details}
							onChange={(e) => {
								const next = e.target.value;
								setDetails(next);
								if (detailsTouched && !validateDetails(next)) {
									setDetailsError(undefined);
								}
							}}
							onBlur={() => {
								if (detailsTouched || details.length > 0) {
									setDetailsTouched(true);
									setDetailsError(validateDetails(details));
								}
							}}
							aria-invalid={Boolean(detailsError)}
							aria-describedby={
								detailsError
									? `${detailsHelpId} ${detailsErrorId}`
									: detailsHelpId
							}
							placeholder={m.report_dialog_details_placeholder()}
							className={cn(
								"field-sizing-fixed min-h-24 w-full rounded-xl border bg-background px-3.5 py-2.5 text-base md:text-sm text-foreground placeholder:text-muted-foreground/80 shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-0",
								detailsError ? "border-destructive" : "border-border",
							)}
						/>
						<p id={detailsHelpId} className="text-[11px] text-muted-foreground">
							{m.report_dialog_details_help()}
						</p>
						{detailsError && (
							<p
								id={detailsErrorId}
								role="alert"
								className="text-xs font-medium text-danger-foreground"
							>
								{detailsError}
							</p>
						)}
					</div>

					<div className="space-y-1.5">
						<Label
							htmlFor={emailId}
							className="block text-xs font-bold uppercase tracking-wider text-muted-foreground leading-normal"
						>
							{m.report_dialog_email_label()}
						</Label>
						<Input
							ref={emailRef}
							id={emailId}
							name="email"
							type="email"
							inputMode="email"
							autoComplete="email"
							autoCorrect="off"
							autoCapitalize="none"
							spellCheck={false}
							enterKeyHint="done"
							value={email}
							onChange={(e) => {
								const next = e.target.value;
								setEmail(next);
								if (emailTouched && !validateEmail(next)) {
									setEmailError(undefined);
								}
							}}
							onBlur={() => {
								if (emailTouched || email.trim().length > 0) {
									setEmailTouched(true);
									setEmailError(validateEmail(email));
								}
							}}
							aria-invalid={Boolean(emailError)}
							aria-describedby={emailError ? emailErrorId : undefined}
							placeholder={m.report_dialog_email_placeholder()}
							className={cn(
								"h-auto min-h-11 w-full rounded-xl border bg-background px-3.5 py-2 text-base md:text-sm text-foreground placeholder:text-muted-foreground/80 shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-0",
								emailError ? "border-destructive" : "border-border",
							)}
						/>
						{emailError && (
							<p
								id={emailErrorId}
								role="alert"
								className="text-xs font-medium text-danger-foreground"
							>
								{emailError}
							</p>
						)}
					</div>

					<DialogFooter className="pt-2 flex-row flex-wrap items-center justify-end gap-2 border-t border-border/70">
						<DialogClose asChild>
							<Button
								type="button"
								variant="outline"
								className="h-auto min-h-10 px-4 py-2 rounded-full border-border bg-card text-xs font-bold text-foreground hover:bg-secondary"
							>
								{m.common_cancel()}
							</Button>
						</DialogClose>
						<Button
							type="submit"
							className="h-auto min-h-10 px-5 py-2 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold gap-1.5"
						>
							<CheckCircle2 className="size-4" aria-hidden="true" />
							<span>{m.report_dialog_submit()}</span>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
