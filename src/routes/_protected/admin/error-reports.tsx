import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { PaginationState } from "@tanstack/react-table";
import {
	columnFilteringFeature,
	columnPinningFeature,
	columnSizingFeature,
	columnVisibilityFeature,
	createColumnHelper,
	globalFilteringFeature,
	rowPaginationFeature,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import {
	Check,
	ChevronDown,
	ExternalLink,
	Flag,
	Package,
	RotateCcw,
	Search,
	X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
	AdminDataTable,
	AdminTablePagination,
} from "#/components/admin/AdminDataTable";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
} from "#/components/ui/input-group";
import { Spinner } from "#/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { usePersistedColumnVisibility } from "#/hooks/use-persisted-column-visibility";
import {
	PAGE_INDEX_MAX,
	SEARCH_TEXT_MAX,
	searchTextSchema,
} from "#/lib/input-limits";
import { getProductImageVariantUrl } from "#/lib/product-image";
import {
	openErrorReportsCountQueryOptions,
	productErrorReportsQueryOptions,
} from "#/queries/error-report-queries";
import {
	type getProductErrorReports,
	updateProductErrorReportStatus,
} from "#/server/error-report-functions";

type ReportStatusFilter = "open" | "resolved" | "dismissed" | "all";
type ReportStatus = "open" | "resolved" | "dismissed";

const errorReportsSearchSchema = z.object({
	page: z.number().int().min(1).max(PAGE_INDEX_MAX).optional().catch(undefined),
	q: searchTextSchema.optional().catch(undefined),
	status: z
		.enum(["open", "resolved", "dismissed", "all"])
		.optional()
		.catch(undefined),
});

export const Route = createFileRoute("/_protected/admin/error-reports")({
	component: ErrorReportsAdminPage,
	validateSearch: errorReportsSearchSchema,
	loaderDeps: ({ search }) => ({
		page: search.page ?? 1,
		q: search.q ?? "",
		status: search.status ?? ("open" as const),
	}),
	loader: async ({ context: { queryClient }, deps }) => {
		await Promise.all([
			queryClient.query({
				...productErrorReportsQueryOptions({
					pageIndex: Math.max(0, deps.page - 1),
					pageSize: 10,
					status: deps.status,
					globalFilter: deps.q,
				}),
				staleTime: "static",
			}),
			queryClient.query({
				...openErrorReportsCountQueryOptions(),
				staleTime: "static",
			}),
		]);
	},
});

type ErrorReportRow = NonNullable<
	Awaited<ReturnType<typeof getProductErrorReports>>["data"]
>[number];

const EMPTY_REPORTS: ErrorReportRow[] = [];

const features = tableFeatures({
	columnFilteringFeature,
	globalFilteringFeature,
	columnVisibilityFeature,
	columnPinningFeature,
	columnSizingFeature,
	rowPaginationFeature,
});
const columnHelper = createColumnHelper<typeof features, ErrorReportRow>();

function formatReportDateTime(value: Date | string | null | undefined): string {
	if (!value) return "—";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "—";
	return date.toLocaleString("en-US", {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

function shouldShowReadMore(details: string): boolean {
	return details.length > 140 || details.includes("\n");
}

function StatusBadge({ status }: { status: ReportStatus }) {
	if (status === "open") {
		return (
			<Badge className="bg-amber-500 text-white hover:bg-amber-500 whitespace-nowrap">
				Open
			</Badge>
		);
	}
	if (status === "resolved") {
		return (
			<Badge
				variant="outline"
				className="whitespace-nowrap border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40"
			>
				Resolved
			</Badge>
		);
	}
	return (
		<Badge variant="secondary" className="whitespace-nowrap">
			Dismissed
		</Badge>
	);
}

function ErrorReportsAdminPage() {
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const queryClient = useQueryClient();
	const updateStatusFn = useServerFn(updateProductErrorReportStatus);

	const pageSize = 10;
	const pageIndex = Math.max(0, (search.page ?? 1) - 1);
	const urlQ = search.q ?? "";
	const statusFilter: ReportStatusFilter = search.status ?? "open";

	const [searchInput, setSearchInput] = useState(urlQ);
	const [prevUrlQ, setPrevUrlQ] = useState(urlQ);
	if (urlQ !== prevUrlQ) {
		setPrevUrlQ(urlQ);
		setSearchInput(urlQ);
	}

	useEffect(() => {
		if (searchInput === urlQ) return;
		const timer = setTimeout(() => {
			navigate({
				search: (prev) => ({
					...prev,
					q: searchInput || undefined,
					page: undefined,
				}),
				replace: true,
			});
		}, 500);
		return () => clearTimeout(timer);
	}, [searchInput, urlQ, navigate]);

	const pagination = useMemo<PaginationState>(
		() => ({ pageIndex, pageSize }),
		[pageIndex],
	);

	const [columnVisibility, setColumnVisibility] = usePersistedColumnVisibility(
		"admin:error-reports:columnVisibility",
	);
	const [inspectingReport, setInspectingReport] =
		useState<ErrorReportRow | null>(null);

	const queryArgs = useMemo(
		() => ({
			pageIndex,
			pageSize,
			status: statusFilter,
			globalFilter: urlQ,
		}),
		[pageIndex, statusFilter, urlQ],
	);

	const { data: result, isPlaceholderData } = useQuery({
		...productErrorReportsQueryOptions(queryArgs),
		placeholderData: keepPreviousData,
	});

	const { data: openCountData } = useQuery(openErrorReportsCountQueryOptions());
	const openCount = openCountData?.count ?? 0;

	useEffect(() => {
		if (!result || isPlaceholderData) return;
		const totalPages = Math.max(1, Math.ceil(result.rowCount / pageSize));
		const currentPage = pageIndex + 1;
		if (currentPage > totalPages) {
			navigate({
				search: (prev) => ({
					...prev,
					page: totalPages > 1 ? totalPages : undefined,
				}),
				replace: true,
			});
		}
	}, [result, isPlaceholderData, pageIndex, navigate]);

	const statusMutation = useMutation({
		mutationFn: (vars: {
			reportId: string;
			status: ReportStatus;
			productId: string;
		}) =>
			updateStatusFn({
				data: {
					reportId: vars.reportId,
					status: vars.status,
				},
			}),
		onSuccess: (res, vars) => {
			if (res.status === "conflict_open_exists") {
				toast.error(
					"Cannot reopen: this user already has another open report for this product.",
				);
				return;
			}

			if (vars.status === "resolved") {
				toast.success("Report marked as resolved.");
			} else if (vars.status === "dismissed") {
				toast.success("Report dismissed.");
			} else {
				toast.success("Report reopened.");
			}

			setInspectingReport((prev) =>
				prev && prev.id === vars.reportId ? null : prev,
			);

			queryClient.invalidateQueries({ queryKey: ["productErrorReports"] });
			queryClient.invalidateQueries({ queryKey: ["openErrorReportsCount"] });
			queryClient.invalidateQueries({
				queryKey: ["productOpenErrorReports"],
			});
			queryClient.invalidateQueries({ queryKey: ["allProducts"] });
			queryClient.invalidateQueries({ queryKey: ["adminDashboardStats"] });
			queryClient.invalidateQueries({
				queryKey: ["myOpenProductErrorReport", vars.productId],
			});
		},
		onError: (error) => {
			console.error("Failed to update error report status:", error);
			toast.error("Failed to update report status.");
		},
	});

	const handleStatusChange = useCallback(
		(report: ErrorReportRow, nextStatus: ReportStatus) => {
			statusMutation.mutate({
				reportId: report.id,
				status: nextStatus,
				productId: report.product.id,
			});
		},
		[statusMutation],
	);

	const pendingReportId = statusMutation.isPending
		? statusMutation.variables?.reportId
		: undefined;

	const columns = useMemo(
		() => [
			columnHelper.accessor((row) => row.product.name, {
				id: "product",
				header: "Product",
				enableColumnFilter: false,
				enableHiding: false,
				cell: (info) => {
					const report = info.row.original;
					const { product } = report;
					return (
						<Link
							to="/admin/add-product"
							search={{ productId: product.id, reportId: report.id }}
							className="flex items-center gap-3 min-w-52 max-w-72 group"
						>
							{product.imageFrontUrl ? (
								<img
									src={getProductImageVariantUrl(
										product.imageFrontUrl,
										"thumb",
									)}
									alt={product.name}
									loading="lazy"
									decoding="async"
									className="w-10 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 object-contain p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
								/>
							) : (
								<div className="w-10 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
									<Package className="size-4" aria-hidden="true" />
								</div>
							)}
							<div className="min-w-0">
								{product.brand && (
									<p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground truncate">
										{product.brand}
									</p>
								)}
								<p className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-primary group-hover:underline truncate">
									{product.name}
								</p>
							</div>
						</Link>
					);
				},
			}),
			columnHelper.accessor((row) => row.details, {
				id: "details",
				header: "Report Details",
				enableColumnFilter: false,
				cell: (info) => {
					const report = info.row.original;
					const details = info.getValue();
					return (
						<div className="min-w-60 max-w-md space-y-1">
							<p className="line-clamp-2 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
								{details}
							</p>
							{shouldShowReadMore(details) && (
								<Button
									type="button"
									variant="link"
									size="sm"
									onClick={() => setInspectingReport(report)}
									className="h-auto p-0 text-xs font-medium text-primary"
								>
									Read more
								</Button>
							)}
						</div>
					);
				},
			}),
			columnHelper.accessor(
				(row) =>
					row.submittedBy?.name || row.submittedBy?.email || "Deleted account",
				{
					id: "submittedBy",
					header: "Submitted By",
					enableColumnFilter: false,
					cell: (info) => {
						const report = info.row.original;
						const submitterLabel = info.getValue();
						return (
							<div className="whitespace-nowrap space-y-0.5">
								<p className="text-sm font-medium text-slate-800 dark:text-slate-200">
									{submitterLabel}
								</p>
								<p className="text-xs text-muted-foreground tabular-nums">
									{formatReportDateTime(report.createdAt)}
								</p>
							</div>
						);
					},
				},
			),
			columnHelper.accessor((row) => row.status, {
				id: "status",
				header: "Status",
				enableColumnFilter: false,
				cell: (info) => {
					const report = info.row.original;
					const status = info.getValue();
					const reviewerLabel =
						report.reviewedBy?.name || report.reviewedBy?.email;

					return (
						<div className="space-y-1 whitespace-nowrap">
							<StatusBadge status={status} />
							{status !== "open" && (report.reviewedAt || reviewerLabel) && (
								<p className="text-[11px] text-muted-foreground">
									{reviewerLabel ? `${reviewerLabel} · ` : ""}
									{report.reviewedAt
										? new Date(report.reviewedAt).toLocaleDateString("en-US")
										: ""}
								</p>
							)}
						</div>
					);
				},
			}),
			columnHelper.display({
				id: "actions",
				size: 260,
				header: () => <div className="text-right">Actions</div>,
				enableColumnFilter: false,
				enableHiding: false,
				cell: (info) => {
					const report = info.row.original;
					const isUpdating = pendingReportId === report.id;

					return (
						<div className="flex justify-end items-center gap-1.5 whitespace-nowrap">
							<Button variant="ghost" size="sm" className="h-8 px-2.5" asChild>
								<Link
									to="/admin/add-product"
									search={{ productId: report.product.id, reportId: report.id }}
								>
									Review Product
								</Link>
							</Button>

							{report.status === "open" ? (
								<>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={isUpdating}
										onClick={() => handleStatusChange(report, "resolved")}
										className="h-8 px-2.5 gap-1 text-xs border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
									>
										{isUpdating ? (
											<Spinner className="size-3.5" aria-hidden="true" />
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
										onClick={() => handleStatusChange(report, "dismissed")}
										className="h-8 px-2.5 gap-1 text-xs text-muted-foreground hover:text-foreground"
									>
										<X className="size-3.5" aria-hidden="true" />
										<span>Dismiss</span>
									</Button>
								</>
							) : (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={isUpdating}
									onClick={() => handleStatusChange(report, "open")}
									className="h-8 px-2.5 gap-1 text-xs"
								>
									{isUpdating ? (
										<Spinner className="size-3.5" aria-hidden="true" />
									) : (
										<RotateCcw className="size-3.5" aria-hidden="true" />
									)}
									<span>Reopen</span>
								</Button>
							)}
						</div>
					);
				},
			}),
		],
		[handleStatusChange, pendingReportId],
	);

	const table = useTable<typeof features, ErrorReportRow>({
		features,
		data: result?.data ?? EMPTY_REPORTS,
		columns: columns as any,
		initialState: {
			columnPinning: { start: [], end: ["actions"] },
		},
		state: {
			pagination,
			globalFilter: urlQ,
			columnVisibility,
		},
		rowCount: result?.rowCount ?? 0,
		manualPagination: true,
		manualFiltering: true,
		onPaginationChange: (updater) => {
			const next =
				typeof updater === "function" ? updater(pagination) : updater;
			const nextPage = Math.max(1, next.pageIndex + 1);
			navigate({
				search: (prev) => ({
					...prev,
					page: nextPage > 1 ? nextPage : undefined,
				}),
				replace: true,
			});
		},
		onColumnVisibilityChange: setColumnVisibility,
	});

	const emptyMessage =
		statusFilter === "open"
			? "No open error reports. Everything is up to date!"
			: statusFilter === "all"
				? "No error reports found."
				: `No ${statusFilter} error reports found.`;

	const isInspectingUpdating = Boolean(
		inspectingReport && pendingReportId === inspectingReport.id,
	);

	return (
		<div className="min-w-0 w-full p-4 md:p-6 animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
			{/* Page Header */}
			<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
						<Flag className="w-6 h-6 text-amber-500" aria-hidden="true" />
						<span>Error Reports</span>
					</h1>
					<p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
						Review user-reported label, additive, or recipe discrepancies.
					</p>
				</div>

				<ToggleGroup
					type="single"
					spacing={1}
					value={statusFilter}
					onValueChange={(val) => {
						if (!val) return;
						navigate({
							search: (prev) => ({
								...prev,
								status:
									val === "open" ? undefined : (val as ReportStatusFilter),
								page: undefined,
							}),
							replace: true,
						});
					}}
					aria-label="Filter error reports by status"
					className="flex-wrap bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl self-start gap-1"
				>
					<ToggleGroupItem
						value="open"
						size="sm"
						className="h-8 text-xs px-3 font-medium cursor-pointer rounded-lg gap-1.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
					>
						<span>Open</span>
						{openCount > 0 && (
							<Badge className="ml-0.5 px-1.5 py-0.5 text-[10px] bg-amber-500 text-white font-bold tabular-nums">
								{openCount}
							</Badge>
						)}
					</ToggleGroupItem>
					<ToggleGroupItem
						value="resolved"
						size="sm"
						className="h-8 text-xs px-3 font-medium cursor-pointer rounded-lg data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
					>
						Resolved
					</ToggleGroupItem>
					<ToggleGroupItem
						value="dismissed"
						size="sm"
						className="h-8 text-xs px-3 font-medium cursor-pointer rounded-lg data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
					>
						Dismissed
					</ToggleGroupItem>
					<ToggleGroupItem
						value="all"
						size="sm"
						className="h-8 text-xs px-3 font-medium cursor-pointer rounded-lg data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
					>
						All
					</ToggleGroupItem>
				</ToggleGroup>
			</div>

			{/* Toolbar */}
			<div className="flex flex-wrap items-center justify-between gap-4">
				<InputGroup className="w-full sm:w-80 bg-white dark:bg-slate-900">
					<InputGroupAddon>
						<Search aria-hidden="true" />
					</InputGroupAddon>
					<InputGroupInput
						type="text"
						maxLength={SEARCH_TEXT_MAX}
						value={searchInput}
						onChange={(e) => setSearchInput(e.target.value)}
						aria-label="Search reports by product, brand, or details"
						placeholder="Search product, brand, or report..."
					/>
				</InputGroup>

				<div className="flex items-center gap-4">
					<span className="text-sm font-medium text-slate-500 dark:text-slate-400 tracking-wider tabular-nums">
						{result?.rowCount ?? 0} ROWS
					</span>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="outline"
								size="sm"
								className="ml-auto flex items-center gap-2"
							>
								Columns
								<ChevronDown className="h-4 w-4" aria-hidden="true" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{table
								.getAllLeafColumns()
								.filter((column) => column.getCanHide())
								.map((column) => (
									<DropdownMenuCheckboxItem
										key={column.id}
										className="capitalize"
										checked={column.getIsVisible()}
										onCheckedChange={(value) =>
											column.toggleVisibility(!!value)
										}
									>
										{column.id === "submittedBy"
											? "Submitted By"
											: column.id === "details"
												? "Report Details"
												: column.id}
									</DropdownMenuCheckboxItem>
								))}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>

			<AdminDataTable
				table={table}
				emptyMessage={emptyMessage}
				footer={
					<AdminTablePagination
						pageIndex={pagination.pageIndex}
						pageCount={table.getPageCount()}
						canPreviousPage={table.getCanPreviousPage()}
						canNextPage={table.getCanNextPage()}
						onPreviousPage={() => table.previousPage()}
						onNextPage={() => table.nextPage()}
					/>
				}
			/>

			{/* Full Report Details Dialog */}
			<Dialog
				open={Boolean(inspectingReport)}
				onOpenChange={(open) => {
					if (!open) setInspectingReport(null);
				}}
			>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 text-base">
							<Flag
								className="size-4 text-amber-500 shrink-0"
								aria-hidden="true"
							/>
							<span className="truncate">
								{inspectingReport?.product.brand
									? `${inspectingReport.product.brand} — ${inspectingReport.product.name}`
									: inspectingReport?.product.name}
							</span>
						</DialogTitle>
						<DialogDescription className="flex flex-wrap items-center gap-2 pt-1">
							{inspectingReport && (
								<>
									<StatusBadge status={inspectingReport.status} />
									<span>
										Submitted by{" "}
										{inspectingReport.submittedBy?.name ||
											inspectingReport.submittedBy?.email ||
											"Deleted account"}{" "}
										on {formatReportDateTime(inspectingReport.createdAt)}
									</span>
								</>
							)}
						</DialogDescription>
					</DialogHeader>

					{inspectingReport && (
						<div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 text-sm leading-relaxed whitespace-pre-wrap break-words">
							{inspectingReport.details}
						</div>
					)}

					<DialogFooter className="flex-row flex-wrap items-center justify-between gap-2">
						{inspectingReport && (
							<Button variant="outline" size="sm" asChild className="gap-1.5">
								<Link
									to="/admin/add-product"
									search={{
										productId: inspectingReport.product.id,
										reportId: inspectingReport.id,
									}}
								>
									<span>Review Product</span>
									<ExternalLink className="size-3.5" aria-hidden="true" />
								</Link>
							</Button>
						)}

						<div className="flex items-center gap-2 ml-auto">
							{inspectingReport?.status === "open" ? (
								<>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={isInspectingUpdating}
										onClick={() =>
											inspectingReport &&
											handleStatusChange(inspectingReport, "dismissed")
										}
									>
										Dismiss
									</Button>
									<Button
										type="button"
										size="sm"
										disabled={isInspectingUpdating}
										onClick={() =>
											inspectingReport &&
											handleStatusChange(inspectingReport, "resolved")
										}
										className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
									>
										{isInspectingUpdating ? (
											<Spinner className="size-3.5" aria-hidden="true" />
										) : (
											<Check className="size-3.5" aria-hidden="true" />
										)}
										<span>Resolve</span>
									</Button>
								</>
							) : inspectingReport ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={isInspectingUpdating}
									onClick={() => handleStatusChange(inspectingReport, "open")}
									className="gap-1.5"
								>
									{isInspectingUpdating ? (
										<Spinner className="size-3.5" aria-hidden="true" />
									) : (
										<RotateCcw className="size-3.5" aria-hidden="true" />
									)}
									<span>Reopen</span>
								</Button>
							) : null}
						</div>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
