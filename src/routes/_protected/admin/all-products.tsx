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
import { ChevronDown, Flag, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
	AdminDataTable,
	AdminTablePagination,
	DeleteIconButton,
} from "#/components/admin/AdminDataTable";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { usePersistedColumnVisibility } from "#/hooks/use-persisted-column-visibility";
import {
	PAGE_INDEX_MAX,
	SEARCH_TEXT_MAX,
	searchTextSchema,
} from "#/lib/input-limits";
import { allProductsQueryOptions } from "#/queries/product-queries";
import { storesQueryOptions } from "#/queries/store-queries";
import { deleteProduct, type getAllProducts } from "#/server/product-functions";

const allProductsSearchSchema = z.object({
	page: z.number().int().min(1).max(PAGE_INDEX_MAX).optional().catch(undefined),
	q: searchTextSchema.optional().catch(undefined),
	status: z
		.enum(["approved", "pending_review", "rejected"])
		.optional()
		.catch(undefined),
	store: z.string().optional().catch(undefined),
	additives: z.enum(["unreviewed", "reviewed"]).optional().catch(undefined),
	reports: z.enum(["has_open"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_protected/admin/all-products")({
	component: RouteComponent,
	validateSearch: allProductsSearchSchema,
	loaderDeps: ({ search }) => ({
		page: search.page ?? 1,
		q: search.q ?? "",
		status: search.status ?? "all",
		store: search.store ?? "all",
		additives: search.additives ?? "all",
		reports: search.reports ?? "all",
	}),
	loader: async ({ context: { queryClient }, deps }) => {
		await Promise.all([
			queryClient.query({
				...allProductsQueryOptions({
					pageIndex: Math.max(0, deps.page - 1),
					pageSize: 10,
					globalFilter: deps.q,
					statusFilter: deps.status,
					storeFilter: deps.store,
					additivesFilter: deps.additives,
					reportsFilter: deps.reports as "all" | "has_open",
				}),
				staleTime: "static",
			}),
			queryClient.query({
				...storesQueryOptions(),
				staleTime: "static",
			}),
		]);
	},
});

type ProductData = NonNullable<
	Awaited<ReturnType<typeof getAllProducts>>["data"]
>[0];

const EMPTY_PRODUCTS: ProductData[] = [];

const features = tableFeatures({
	columnFilteringFeature,
	globalFilteringFeature,
	columnVisibilityFeature,
	columnPinningFeature,
	columnSizingFeature,
	rowPaginationFeature,
});
const columnHelper = createColumnHelper<typeof features, ProductData>();

function RouteComponent() {
	const deleteProductFn = useServerFn(deleteProduct);
	const search = Route.useSearch();
	const navigate = Route.useNavigate();

	const pageSize = 10;
	const pageIndex = Math.max(0, (search.page ?? 1) - 1);
	const urlQ = search.q ?? "";
	const statusFilter = search.status ?? "all";
	const storeFilter = search.store ?? "all";
	const additivesFilter = search.additives ?? "all";
	const reportsFilter = (search.reports ?? "all") as "all" | "has_open";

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
		}, 1000);
		return () => clearTimeout(timer);
	}, [searchInput, urlQ, navigate]);

	const pagination = useMemo<PaginationState>(
		() => ({ pageIndex, pageSize }),
		[pageIndex],
	);

	const [columnVisibility, setColumnVisibility] = usePersistedColumnVisibility(
		"admin:all-products:columnVisibility",
	);
	const [deletingProduct, setDeletingProduct] = useState<{
		id: string;
		name: string;
	} | null>(null);

	const queryArgs = useMemo(
		() => ({
			pageIndex,
			pageSize,
			globalFilter: urlQ,
			statusFilter,
			storeFilter,
			additivesFilter,
			reportsFilter,
		}),
		[
			pageIndex,
			urlQ,
			statusFilter,
			storeFilter,
			additivesFilter,
			reportsFilter,
		],
	);

	const {
		data: result,
		isPlaceholderData,
		refetch,
	} = useQuery({
		...allProductsQueryOptions(queryArgs),
		placeholderData: keepPreviousData,
	});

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

	const { data: storesData } = useQuery(storesQueryOptions());

	const queryClient = useQueryClient();

	const deleteMutation = useMutation({
		mutationFn: (id: string) => deleteProductFn({ data: { id } }),
		onSuccess: () => {
			toast.success("Product deleted successfully!");
			setDeletingProduct(null);
			queryClient.invalidateQueries({ queryKey: ["allProducts"] });
			queryClient.invalidateQueries({ queryKey: ["productErrorReports"] });
			queryClient.invalidateQueries({ queryKey: ["openErrorReportsCount"] });
			queryClient.invalidateQueries({ queryKey: ["adminDashboardStats"] });
			queryClient.invalidateQueries({ queryKey: ["homeData"] });
			queryClient.invalidateQueries({ queryKey: ["searchResults"] });
			queryClient.invalidateQueries({ queryKey: ["categories"] });
			queryClient.invalidateQueries({ queryKey: ["activeCategories"] });
			refetch();
		},
		onError: (error) => {
			console.error(error);
			toast.error("Failed to delete product.");
		},
	});

	const columns = useMemo(
		() => [
			columnHelper.accessor((row) => row.product.name, {
				id: "name",
				header: "Name",
				enableColumnFilter: false,
				enableHiding: false,
				cell: (info) => {
					const name = info.getValue();
					return (
						<Tooltip>
							<TooltipTrigger asChild>
								<span className="block max-w-57.5 truncate font-medium text-slate-900 dark:text-slate-100">
									{name}
								</span>
							</TooltipTrigger>
							<TooltipContent>{name}</TooltipContent>
						</Tooltip>
					);
				},
			}),
			columnHelper.accessor((row) => row.product.brand, {
				id: "brand",
				header: "Brand",
				enableColumnFilter: false,
				cell: (info) => {
					const brand = info.getValue()?.trim();
					if (!brand) {
						return <span className="text-muted-foreground">—</span>;
					}
					return (
						<Tooltip>
							<TooltipTrigger asChild>
								<span className="block max-w-44 truncate text-slate-700 dark:text-slate-300">
									{brand}
								</span>
							</TooltipTrigger>
							<TooltipContent>{brand}</TooltipContent>
						</Tooltip>
					);
				},
			}),
			columnHelper.accessor((row) => row.categories, {
				id: "categories",
				header: "Categories",
				enableColumnFilter: false,
				cell: (info) => {
					const categories = info.getValue();
					if (!categories || categories.length === 0)
						return (
							<Badge
								variant="outline"
								className="font-normal text-xs whitespace-nowrap border-amber-400 dark:border-amber-700 text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40"
							>
								No category
							</Badge>
						);

					const displayCategories = categories.slice(0, 2);
					const remainingCategories = categories.slice(2);

					return (
						<div className="flex flex-wrap gap-1 max-w-55">
							{displayCategories.map((c) => (
								<Tooltip key={c.id}>
									<TooltipTrigger asChild>
										<Badge
											variant="secondary"
											className="font-normal text-xs max-w-43.75 truncate inline-block align-bottom"
										>
											{c.name}
										</Badge>
									</TooltipTrigger>
									<TooltipContent>{c.name}</TooltipContent>
								</Tooltip>
							))}
							{remainingCategories.length > 0 && (
								<Tooltip>
									<TooltipTrigger asChild>
										<Badge
											variant="outline"
											className="font-normal text-xs whitespace-nowrap text-slate-500"
										>
											+{remainingCategories.length} more
										</Badge>
									</TooltipTrigger>
									<TooltipContent>
										{remainingCategories.map((c) => c.name).join(", ")}
									</TooltipContent>
								</Tooltip>
							)}
						</div>
					);
				},
			}),
			columnHelper.accessor((row) => row.stores, {
				id: "stores",
				header: "Stores",
				enableColumnFilter: false,
				cell: (info) => {
					const stores = info.getValue();
					if (!stores || stores.length === 0) {
						return (
							<Badge
								variant="outline"
								className="font-normal text-xs whitespace-nowrap border-amber-400 dark:border-amber-700 text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40"
							>
								No store
							</Badge>
						);
					}

					const displayStores = stores.slice(0, 2);
					const remainingStores = stores.slice(2);

					return (
						<div className="flex flex-wrap gap-1 max-w-42.5">
							{displayStores.map((s) => (
								<Tooltip key={s.id}>
									<TooltipTrigger asChild>
										<Badge
											variant="secondary"
											className="font-normal text-xs max-w-32.5 truncate inline-block align-bottom"
										>
											{s.name}
										</Badge>
									</TooltipTrigger>
									<TooltipContent>{s.name}</TooltipContent>
								</Tooltip>
							))}
							{remainingStores.length > 0 && (
								<Tooltip>
									<TooltipTrigger asChild>
										<Badge
											variant="outline"
											className="font-normal text-xs whitespace-nowrap text-slate-500"
										>
											+{remainingStores.length} more
										</Badge>
									</TooltipTrigger>
									<TooltipContent>
										{remainingStores.map((s) => s.name).join(", ")}
									</TooltipContent>
								</Tooltip>
							)}
						</div>
					);
				},
			}),
			columnHelper.accessor((row) => row.product.status, {
				id: "status",
				header: "Status",
				enableColumnFilter: false,
				cell: (info) => {
					const status = info.getValue();
					return (
						<Badge
							variant={
								status === "rejected"
									? "destructive"
									: status === "approved"
										? "default"
										: "secondary"
							}
							className="whitespace-nowrap"
						>
							{status.replace("_", " ")}
						</Badge>
					);
				},
			}),
			columnHelper.accessor((row) => row.product.highlightedAdditives, {
				id: "additives",
				header: "Additives",
				enableColumnFilter: false,
				cell: (info) => {
					const marked = info.getValue();
					if (marked == null) {
						return (
							<Badge
								variant="outline"
								className="font-normal text-xs whitespace-nowrap border-amber-400 dark:border-amber-700 text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40"
							>
								Unreviewed
							</Badge>
						);
					}
					if (marked.length === 0) {
						return (
							<Badge
								variant="outline"
								className="font-normal text-xs whitespace-nowrap border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40"
							>
								0 marked
							</Badge>
						);
					}
					return (
						<Badge
							variant="outline"
							className="font-medium text-xs whitespace-nowrap border-amber-400/80 dark:border-amber-700 text-amber-900 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-950/60"
						>
							{marked.length} marked
						</Badge>
					);
				},
			}),
			columnHelper.accessor((row) => row.openErrorReportsCount, {
				id: "reports",
				header: "Reports",
				enableColumnFilter: false,
				cell: (info) => {
					const count = info.getValue();
					if (!count || count <= 0) {
						return <span className="text-muted-foreground">—</span>;
					}
					return (
						<Link
							to="/admin/add-product"
							search={{ productId: info.row.original.product.id }}
							className="inline-flex"
						>
							<Badge
								variant="outline"
								className="gap-1 font-medium text-xs whitespace-nowrap border-red-300 dark:border-red-800/80 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 transition-colors tabular-nums"
							>
								<Flag className="size-3" aria-hidden="true" />
								<span>{count} open</span>
							</Badge>
						</Link>
					);
				},
			}),
			columnHelper.accessor((row) => row.product.createdAt, {
				id: "date",
				header: "Date Added",
				enableColumnFilter: false,
				cell: (info) => {
					const date = new Date(info.getValue());
					return (
						<span className="whitespace-nowrap tabular-nums">
							{date.toLocaleDateString("en-US")}
						</span>
					);
				},
			}),
			columnHelper.display({
				id: "actions",
				size: 112,
				header: () => <div className="text-right">Actions</div>,
				enableColumnFilter: false,
				enableHiding: false,
				cell: (info) => (
					<div className="flex justify-end items-center gap-1 whitespace-nowrap">
						<Button variant="ghost" size="sm" className="h-8 px-2.5" asChild>
							<Link
								to="/admin/add-product"
								search={{ productId: info.row.original.product.id }}
							>
								Review
							</Link>
						</Button>
						<DeleteIconButton
							label="Delete product"
							onClick={() =>
								setDeletingProduct({
									id: info.row.original.product.id,
									name: info.row.original.product.name,
								})
							}
						/>
					</div>
				),
			}),
		],
		[],
	);

	const table = useTable<typeof features, ProductData>({
		features,
		data: result?.data ?? EMPTY_PRODUCTS,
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

	return (
		<div className="min-w-0 w-full p-4 md:p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
			<div className="mb-6 flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-wrap items-center gap-4 w-full xl:w-auto">
					<InputGroup className="w-full sm:w-64 bg-white dark:bg-slate-900">
						<InputGroupAddon>
							<Search aria-hidden="true" />
						</InputGroupAddon>
						<InputGroupInput
							type="text"
							maxLength={SEARCH_TEXT_MAX}
							value={searchInput}
							onChange={(e) => setSearchInput(e.target.value)}
							aria-label="Search products or brands"
							placeholder="Search products or brands..."
						/>
					</InputGroup>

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
										val === "all"
											? undefined
											: (val as "approved" | "pending_review" | "rejected"),
									page: undefined,
								}),
								replace: true,
							});
						}}
						aria-label="Filter products by status"
						className="flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-lg self-start gap-1"
					>
						{(["all", "approved", "pending_review", "rejected"] as const).map(
							(status) => (
								<ToggleGroupItem
									key={status}
									value={status}
									size="sm"
									className="h-7 rounded-md px-3 text-xs font-medium cursor-pointer data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
								>
									{status === "all"
										? "ALL"
										: status.replace("_", " ").toUpperCase()}
								</ToggleGroupItem>
							),
						)}
					</ToggleGroup>

					<Select
						value={storeFilter}
						onValueChange={(val) => {
							navigate({
								search: (prev) => ({
									...prev,
									store: val === "all" ? undefined : val,
									page: undefined,
								}),
								replace: true,
							});
						}}
					>
						<SelectTrigger className="w-full sm:w-44 h-9 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
							<SelectValue placeholder="All Stores" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All Stores</SelectItem>
							<SelectItem
								value="missing"
								className="text-amber-600 dark:text-amber-400 font-medium"
							>
								⚠️ Missing Store
							</SelectItem>
							{storesData?.map((store) => (
								<SelectItem key={store.id} value={store.id}>
									{store.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>

					<Select
						value={additivesFilter}
						onValueChange={(val) => {
							navigate({
								search: (prev) => ({
									...prev,
									additives:
										val === "all"
											? undefined
											: (val as "unreviewed" | "reviewed"),
									page: undefined,
								}),
								replace: true,
							});
						}}
					>
						<SelectTrigger
							aria-label="Filter by additive review status"
							className="w-full sm:w-44 h-9 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
						>
							<SelectValue placeholder="All Additives" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All Additives</SelectItem>
							<SelectItem value="unreviewed">Needs Review</SelectItem>
							<SelectItem value="reviewed">Reviewed</SelectItem>
						</SelectContent>
					</Select>

					<Select
						value={reportsFilter}
						onValueChange={(val) => {
							navigate({
								search: (prev) => ({
									...prev,
									reports: val === "has_open" ? "has_open" : undefined,
									page: undefined,
								}),
								replace: true,
							});
						}}
					>
						<SelectTrigger
							aria-label="Filter by error reports"
							className="w-full sm:w-44 h-9 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
						>
							<SelectValue placeholder="All Reports" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All Reports</SelectItem>
							<SelectItem value="has_open">Has Open Reports</SelectItem>
						</SelectContent>
					</Select>
				</div>

				<div className="flex items-center gap-4">
					<span className="text-sm font-medium text-slate-500 dark:text-slate-400 tracking-wider">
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
								<ChevronDown className="h-4 w-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{table
								.getAllLeafColumns()
								.filter((column) => column.getCanHide())
								.map((column) => {
									return (
										<DropdownMenuCheckboxItem
											key={column.id}
											className="capitalize"
											checked={column.getIsVisible()}
											onCheckedChange={(value) =>
												column.toggleVisibility(!!value)
											}
										>
											{column.id}
										</DropdownMenuCheckboxItem>
									);
								})}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>

			<AdminDataTable
				table={table}
				emptyMessage="No products waiting for review."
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

			<AlertDialog
				open={!!deletingProduct}
				onOpenChange={(open) => {
					if (!open) setDeletingProduct(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
						<AlertDialogDescription>
							This action cannot be undone. This will permanently delete{" "}
							{deletingProduct ? (
								<strong>{deletingProduct.name}</strong>
							) : (
								"the product"
							)}
							.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deleteMutation.isPending}>
							Cancel
						</AlertDialogCancel>
						<AlertDialogAction
							disabled={deleteMutation.isPending}
							onClick={() => {
								if (deletingProduct) {
									deleteMutation.mutate(deletingProduct.id);
								}
							}}
						>
							{deleteMutation.isPending ? "Deleting..." : "Delete"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
