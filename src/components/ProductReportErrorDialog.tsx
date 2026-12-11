import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Clock, Flag, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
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
import { Label } from "#/components/ui/label";
import { Spinner } from "#/components/ui/spinner";
import { Textarea } from "#/components/ui/textarea";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { myOpenProductErrorReportQueryOptions } from "#/queries/error-report-queries";
import { submitProductErrorReport } from "#/server/error-report-functions";

const MAX_DETAILS_LENGTH = 2000;
const COUNTER_THRESHOLD = 1600;

function validateDetails(value: string): string | undefined {
	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return m.report_dialog_details_required();
	}
	if (trimmed.length > MAX_DETAILS_LENGTH) {
		return m.report_dialog_details_too_long();
	}
	return undefined;
}

export function ProductReportErrorDialog({
	open,
	onClose,
	productId,
	productName,
	productBrand,
	hasOpenReport = false,
}: {
	open: boolean;
	onClose: () => void;
	productId: string;
	productName: string;
	productBrand?: string | null;
	hasOpenReport?: boolean;
}) {
	const detailsRef = useRef<HTMLTextAreaElement>(null);
	const detailsId = useId();
	const detailsHelpId = useId();
	const detailsErrorId = useId();

	const queryClient = useQueryClient();
	const submitReportFn = useServerFn(submitProductErrorReport);

	const [details, setDetails] = useState("");
	const [detailsTouched, setDetailsTouched] = useState(false);
	const [detailsError, setDetailsError] = useState<string | undefined>();

	const submitMutation = useMutation({
		mutationFn: (trimmedDetails: string) =>
			submitReportFn({
				data: {
					productId,
					details: trimmedDetails,
				},
			}),
		onSuccess: (result) => {
			if (result.status === "created") {
				queryClient.setQueryData(
					myOpenProductErrorReportQueryOptions(productId).queryKey,
					{
						hasOpenReport: true,
						createdAt: result.report.createdAt,
					},
				);
				queryClient.invalidateQueries({
					queryKey: ["myOpenProductErrorReport", productId],
				});
				toast.success(m.report_dialog_success());
				setDetails("");
				setDetailsTouched(false);
				setDetailsError(undefined);
				onClose();
				return;
			}

			if (result.status === "already_open") {
				queryClient.setQueryData(
					myOpenProductErrorReportQueryOptions(productId).queryKey,
					{
						hasOpenReport: true,
						createdAt: new Date(),
					},
				);
				queryClient.invalidateQueries({
					queryKey: ["myOpenProductErrorReport", productId],
				});
			}
		},
		onError: (error) => {
			console.error("Failed to submit product error report:", error);
			toast.error(m.report_dialog_error_submit());
		},
	});

	const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		e.stopPropagation();

		if (hasOpenReport || submitMutation.isPending) {
			return;
		}

		const nextDetailsError = validateDetails(details);
		setDetailsTouched(true);
		setDetailsError(nextDetailsError);

		if (nextDetailsError) {
			detailsRef.current?.focus();
			return;
		}

		submitMutation.mutate(details.trim());
	};

	const trimmedLength = details.trim().length;
	const showCharCounter = trimmedLength >= COUNTER_THRESHOLD;

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen && !submitMutation.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent
				showCloseButton={false}
				onOpenAutoFocus={(e) => {
					if (!hasOpenReport) {
						e.preventDefault();
						detailsRef.current?.focus();
					}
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
							disabled={submitMutation.isPending}
							aria-label={m.common_close_dialog()}
							className="size-9 rounded-full bg-card border-border text-muted-foreground hover:text-foreground hover:border-ring hover:bg-secondary shrink-0"
						>
							<X className="size-4" aria-hidden="true" />
						</Button>
					</DialogClose>
				</DialogHeader>

				{hasOpenReport ? (
					<div className="p-5 space-y-4 overflow-y-auto">
						<div className="rounded-xl bg-background border border-border px-3.5 py-2.5">
							<p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
								{m.report_dialog_product_label()}
							</p>
							<p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
								{productBrand
									? `${productBrand} — ${productName}`
									: productName}
							</p>
						</div>

						<div className="rounded-2xl border border-primary/20 bg-accent/55 p-4 flex items-start gap-3">
							<span className="w-8 h-8 rounded-full bg-card border border-primary/20 text-brand-link flex items-center justify-center shrink-0 mt-0.5">
								<Clock className="w-4 h-4" aria-hidden="true" />
							</span>
							<div className="space-y-1 min-w-0">
								<p className="text-sm font-bold text-foreground leading-snug">
									{m.report_dialog_already_open_title()}
								</p>
								<p className="text-xs sm:text-[13px] text-foreground/80 leading-relaxed">
									{m.report_dialog_already_open_body()}
								</p>
							</div>
						</div>

						<DialogFooter className="pt-2 flex-row flex-wrap items-center justify-end gap-2 border-t border-border/70">
							<DialogClose asChild>
								<Button
									type="button"
									className="h-auto min-h-10 px-5 py-2 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold"
								>
									{m.common_close()}
								</Button>
							</DialogClose>
						</DialogFooter>
					</div>
				) : (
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
								{productBrand
									? `${productBrand} — ${productName}`
									: productName}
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
								disabled={submitMutation.isPending}
								value={details}
								onChange={(e) => {
									const next = e.target.value;
									setDetails(next);
									if (detailsTouched) {
										setDetailsError(validateDetails(next));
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
							<div className="flex items-start justify-between gap-2">
								<p
									id={detailsHelpId}
									className="text-[11px] text-muted-foreground"
								>
									{m.report_dialog_details_help()}
								</p>
								{showCharCounter && (
									<span
										className={cn(
											"text-[11px] font-medium tabular-nums shrink-0",
											trimmedLength > MAX_DETAILS_LENGTH
												? "text-danger-foreground"
												: "text-muted-foreground",
										)}
									>
										{trimmedLength}/{MAX_DETAILS_LENGTH}
									</span>
								)}
							</div>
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

						<DialogFooter className="pt-2 flex-row flex-wrap items-center justify-end gap-2 border-t border-border/70">
							<DialogClose asChild>
								<Button
									type="button"
									variant="outline"
									disabled={submitMutation.isPending}
									className="h-auto min-h-10 px-4 py-2 rounded-full border-border bg-card text-xs font-bold text-foreground hover:bg-secondary"
								>
									{m.common_cancel()}
								</Button>
							</DialogClose>
							<Button
								type="submit"
								disabled={submitMutation.isPending}
								className="h-auto min-h-10 px-5 py-2 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold gap-1.5"
							>
								{submitMutation.isPending ? (
									<>
										<Spinner className="size-4" aria-hidden="true" />
										<span>{m.report_dialog_submitting()}</span>
									</>
								) : (
									<>
										<CheckCircle2 className="size-4" aria-hidden="true" />
										<span>{m.report_dialog_submit()}</span>
									</>
								)}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
