import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Flag, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { Spinner } from "#/components/ui/spinner";
import { cn } from "#/lib/utils";
import {
	type getOpenErrorReportsForProduct,
	updateProductErrorReportStatus,
} from "#/server/error-report-functions";

export type OpenErrorReportItem = Awaited<
	ReturnType<typeof getOpenErrorReportsForProduct>
>[number];

function formatCompactTimestamp(value: Date | string): string {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "—";
	return date.toLocaleString("en-US", {
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

export function ProductOpenReportsPanel({
	productId,
	reports,
	highlightedReportId,
}: {
	productId: string;
	reports: OpenErrorReportItem[];
	highlightedReportId?: string;
}) {
	const queryClient = useQueryClient();
	const updateStatusFn = useServerFn(updateProductErrorReportStatus);

	const initialItem =
		highlightedReportId && reports.some((r) => r.id === highlightedReportId)
			? highlightedReportId
			: (reports[0]?.id ?? "");

	const [openItem, setOpenItem] = useState<string>(initialItem);

	useEffect(() => {
		if (
			highlightedReportId &&
			reports.some((r) => r.id === highlightedReportId)
		) {
			setOpenItem(highlightedReportId);
		}
	}, [highlightedReportId, reports]);

	useEffect(() => {
		setOpenItem((prev) => {
			if (prev === "") return "";
			if (reports.some((r) => r.id === prev)) return prev;
			return reports[0]?.id ?? "";
		});
	}, [reports]);

	const statusMutation = useMutation({
		mutationFn: (vars: {
			reportId: string;
			status: "resolved" | "dismissed";
		}) =>
			updateStatusFn({
				data: {
					reportId: vars.reportId,
					status: vars.status,
				},
			}),
		onSuccess: (_res, vars) => {
			toast.success(
				vars.status === "resolved"
					? "Report marked as resolved."
					: "Report dismissed.",
			);
			queryClient.invalidateQueries({
				queryKey: ["productOpenErrorReports", productId],
			});
			queryClient.invalidateQueries({ queryKey: ["productErrorReports"] });
			queryClient.invalidateQueries({ queryKey: ["openErrorReportsCount"] });
			queryClient.invalidateQueries({ queryKey: ["allProducts"] });
			queryClient.invalidateQueries({ queryKey: ["adminDashboardStats"] });
			queryClient.invalidateQueries({
				queryKey: ["myOpenProductErrorReport", productId],
			});
		},
		onError: (error) => {
			console.error("Failed to update error report status:", error);
			toast.error("Failed to update report status.");
		},
	});

	if (reports.length === 0) {
		return null;
	}

	const pendingReportId = statusMutation.isPending
		? statusMutation.variables?.reportId
		: undefined;

	return (
		<Card className="py-0 gap-0 overflow-hidden border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
			<div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
				<div className="flex items-center gap-2 min-w-0">
					<Flag className="size-4 text-amber-500 shrink-0" aria-hidden="true" />
					<span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
						Open Error Reports
					</span>
				</div>
				<Badge className="px-1.5 py-0.5 text-[11px] font-bold bg-amber-500 text-white hover:bg-amber-500 tabular-nums shrink-0">
					{reports.length}
				</Badge>
			</div>

			<Accordion
				type="single"
				collapsible
				value={openItem}
				onValueChange={setOpenItem}
				className="divide-y divide-slate-200 dark:divide-slate-800"
			>
				{reports.map((report) => {
					const isSelected = Boolean(
						highlightedReportId && report.id === highlightedReportId,
					);
					const isUpdating = pendingReportId === report.id;
					const submitterLabel =
						report.submittedBy?.name ||
						report.submittedBy?.email ||
						"Deleted account";

					return (
						<AccordionItem
							key={report.id}
							value={report.id}
							className={cn(
								"border-b-0 px-3",
								isSelected &&
									"bg-amber-50/50 dark:bg-amber-950/20 border-l-2 border-l-amber-500",
							)}
						>
							<AccordionTrigger className="py-3 gap-2 hover:no-underline cursor-pointer items-center">
								<div className="min-w-0 flex-1 flex items-center justify-between gap-2">
									<div className="min-w-0 flex items-center gap-1.5">
										{isSelected && (
											<Badge
												variant="outline"
												className="px-1.5 py-0 text-[10px] font-semibold border-amber-400 text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/50 shrink-0"
											>
												Selected
											</Badge>
										)}
										<span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
											{report.details}
										</span>
									</div>
									<span className="text-[11px] font-normal text-muted-foreground whitespace-nowrap shrink-0 tabular-nums">
										{formatCompactTimestamp(report.createdAt)}
									</span>
								</div>
							</AccordionTrigger>
							<AccordionContent className="pb-3 space-y-2.5">
								<div className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
									{report.details}
								</div>

								<div className="text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-1">
									<span className="truncate">
										By{" "}
										<strong className="font-medium text-slate-700 dark:text-slate-300">
											{submitterLabel}
										</strong>
									</span>
									<span className="tabular-nums">
										{formatCompactTimestamp(report.createdAt)}
									</span>
								</div>

								<div className="flex items-center gap-2 pt-0.5">
									<Button
										type="button"
										size="sm"
										disabled={isUpdating}
										onClick={() =>
											statusMutation.mutate({
												reportId: report.id,
												status: "resolved",
											})
										}
										className="h-7 flex-1 gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
									>
										{isUpdating &&
										statusMutation.variables?.status === "resolved" ? (
											<Spinner className="size-3" aria-hidden="true" />
										) : (
											<Check className="size-3.5" aria-hidden="true" />
										)}
										<span>Resolve</span>
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={isUpdating}
										onClick={() =>
											statusMutation.mutate({
												reportId: report.id,
												status: "dismissed",
											})
										}
										className="h-7 flex-1 gap-1 text-xs"
									>
										{isUpdating &&
										statusMutation.variables?.status === "dismissed" ? (
											<Spinner className="size-3" aria-hidden="true" />
										) : (
											<X className="size-3.5" aria-hidden="true" />
										)}
										<span>Dismiss</span>
									</Button>
								</div>
							</AccordionContent>
						</AccordionItem>
					);
				})}
			</Accordion>
		</Card>
	);
}
