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
import { AlertTriangle, ChevronDown, ExternalLink, Search } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AddCategoryDialog } from "#/components/AddCategoryDialog";
import {
	AdminDataTable,
	AdminTablePagination,
	DeleteIconButton,
} from "#/components/admin/AdminDataTable";
import { Alert, AlertDescription } from "#/components/ui/alert";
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Spinner } from "#/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { useDebounce } from "#/hooks/use-debounce";
import { usePersistedColumnVisibility } from "#/hooks/use-persisted-column-visibility";
import { SEARCH_TEXT_MAX } from "#/lib/input-limits";
import {
	categoriesQueryOptions,
	categoryDeletionBlockersQueryOptions,
} from "#/queries/category-queries";
import {
	deleteCategory,
	type getCategories,
} from "#/server/category-functions";

const allCategoriesSearchSchema = z.object({
	tab: z.enum(["main", "subcategories"]).optional().catch(undefined),
	mainCategoryId: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_protected/admin/all-categories")({
	component: RouteComponent,
	validateSearch: allCategoriesSearchSchema,
	loaderDeps: ({ search }) => {
		const tab = search.tab ?? "main";
		return {
			tab,
			mainCategoryId:
				tab === "subcategories" ? search.mainCategoryId : undefined,
		};
	},
	loader: async ({ context: { queryClient }, deps }) => {
		const promises: Array<Promise<unknown>> = [
			queryClient.query({
				...categoriesQueryOptions({
					pageIndex: 0,
					pageSize: 10,
					globalFilter: "",
					kind: deps.tab === "subcategories" ? "subcategory" : "main",
					parentId: deps.mainCategoryId,
				}),
				staleTime: "static",
			}),
		];

		if (deps.tab === "subcategories") {
			promises.push(
				queryClient.query({
					...categoriesQueryOptions({
						pageIndex: 0,
						pageSize: 1000,
						globalFilter: "",
						kind: "main",
					}),
					staleTime: "static",
				}),
			);
		}

		await Promise.all(promises);
	},
});

type CategoryData = NonNullable<
	Awaited<ReturnType<typeof getCategories>>["data"]
>[0];

const EMPTY_CATEGORIES: CategoryData[] = [];

const features = tableFeatures({
	columnFilteringFeature,
	globalFilteringFeature,
	columnVisibilityFeature,
	columnPinningFeature,
	columnSizingFeature,
	rowPaginationFeature,
});
const columnHelper = createColumnHelper<typeof features, CategoryData>();

type DeletingCategoryTarget = {
	id: string;
	name: string;
	parentId: string | null;
};

type SubcategoryBlocker = {
	id: string;
	name: string;
	iconUrl: string | null;
	parentId: string | null;
};

function DeleteCategoryDialog({
	category,
	isOpen,
	onOpenChange,
	onSuccess,
	onEditSubcategory,
}: {
	category: DeletingCategoryTarget | null;
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	onSuccess: () => void;
	onEditSubcategory: (subcategory: SubcategoryBlocker) => void;
}) {
	const queryClient = useQueryClient();
	const deleteCategoryFn = useServerFn(deleteCategory);

	const {
		data: blockers,
		isLoading,
		isError,
		error,
		refetch,
	} = useQuery(categoryDeletionBlockersQueryOptions(category?.id));

	const deleteMutation = useMutation({
		mutationFn: (id: string) => deleteCategoryFn({ data: { id } }),
		onSuccess: () => {
			toast.success("Category deleted successfully!");
			queryClient.invalidateQueries({ queryKey: ["categories"] });
			queryClient.invalidateQueries({
				queryKey: ["categoryDeletionBlockers"],
			});
			queryClient.invalidateQueries({ queryKey: ["activeCategories"] });
			queryClient.invalidateQueries({ queryKey: ["searchResults"] });
			queryClient.invalidateQueries({ queryKey: ["homeData"] });
			queryClient.invalidateQueries({ queryKey: ["allProducts"] });
			onOpenChange(false);
			onSuccess();
		},
		onError: (err: unknown) => {
			console.error(err);
			toast.error(
				err instanceof Error && err.message
					? err.message
					: "Failed to delete category.",
			);
		},
	});

	if (!category) return null;

	const subcategoryCount = blockers?.totalSubcategoryCount ?? 0;
	const productCount = blockers?.totalProductCount ?? 0;
	const hasBlockers = subcategoryCount > 0 || productCount > 0;
	const categoryKind = category.parentId ? "Subcategory" : "Main Category";

	const blockerSummaryParts: string[] = [];
	if (subcategoryCount > 0) {
		blockerSummaryParts.push(
			`${subcategoryCount} attached subcategor${subcategoryCount === 1 ? "y" : "ies"}`,
		);
	}
	if (productCount > 0) {
		blockerSummaryParts.push(
			`${productCount} associated product${productCount === 1 ? "" : "s"}`,
		);
	}

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-md sm:max-w-lg">
				{isLoading ? (
					<div className="py-8 flex flex-col items-center justify-center gap-3">
						<Spinner
							className="size-8 text-emerald-600"
							aria-label="Checking category dependencies"
						/>
						<p className="text-sm text-slate-500">
							Checking category dependencies...
						</p>
					</div>
				) : isError ? (
					<>
						<DialogHeader>
							<div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/50 flex items-center justify-center text-red-600 dark:text-red-400 mb-2">
								<AlertTriangle className="w-6 h-6" />
							</div>
							<DialogTitle className="text-xl">
								Failed to Check Dependencies
							</DialogTitle>
							<DialogDescription className="text-slate-600 dark:text-slate-300 pt-2">
								{error instanceof Error && error.message
									? error.message
									: "Could not verify whether this category has attached Subcategories or associated products."}
							</DialogDescription>
						</DialogHeader>
						<DialogFooter className="mt-4">
							<Button variant="outline" onClick={() => onOpenChange(false)}>
								Close
							</Button>
							<Button onClick={() => refetch()}>Retry</Button>
						</DialogFooter>
					</>
				) : hasBlockers ? (
					<>
						<DialogHeader>
							<div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-2">
								<AlertTriangle className="w-6 h-6" />
							</div>
							<DialogTitle className="text-xl">
								Cannot Delete {categoryKind}
							</DialogTitle>
							<DialogDescription className="text-slate-600 dark:text-slate-300 pt-2">
								<strong>{category.name}</strong> cannot be deleted because it
								currently has{" "}
								<strong>{blockerSummaryParts.join(" and ")}</strong>.
							</DialogDescription>
						</DialogHeader>

						<Alert className="my-2 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300">
							<AlertDescription className="text-xs text-amber-800 dark:text-amber-300">
								Main Categories with Subcategories and Categories with
								associated products cannot be deleted so no product is left
								without a category. Reassign or remove these dependencies first:
							</AlertDescription>
						</Alert>

						{subcategoryCount > 0 && (
							<div className="space-y-1.5">
								<p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
									Attached Subcategories ({subcategoryCount})
								</p>
								<div className="max-h-44 overflow-y-auto space-y-2 pr-1 border border-slate-200 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900/50">
									{blockers?.subcategories.map((subcat) => (
										<div
											key={subcat.id}
											className="flex items-center justify-between p-2.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 shadow-xs gap-3"
										>
											<p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate min-w-0 flex-1">
												{subcat.name}
											</p>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => onEditSubcategory(subcat)}
												className="shrink-0 h-auto px-2.5 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
											>
												Edit
											</Button>
										</div>
									))}
								</div>
							</div>
						)}

						{productCount > 0 && (
							<div className="space-y-1.5">
								<div className="flex items-center justify-between gap-2">
									<p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
										Associated Products ({productCount})
									</p>
									{blockers && productCount > blockers.products.length && (
										<span className="text-xs text-slate-500 dark:text-slate-400">
											Showing first {blockers.products.length} of {productCount}
										</span>
									)}
								</div>
								<div className="max-h-56 overflow-y-auto space-y-2 pr-1 border border-slate-200 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900/50">
									{blockers?.products.map((p) => (
										<div
											key={p.id}
											className="flex items-center justify-between p-2.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 shadow-xs gap-3"
										>
											<div className="min-w-0 flex-1">
												<div className="flex items-center gap-2">
													<p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
														{p.name}
													</p>
													{p.status !== "approved" && (
														<Badge
															variant={
																p.status === "rejected"
																	? "destructive"
																	: "secondary"
															}
															className="shrink-0 text-[10px] uppercase px-1.5 py-0"
														>
															{p.status.replace("_", " ")}
														</Badge>
													)}
												</div>
												<p className="text-xs text-slate-500 truncate">
													{p.brand}
												</p>
											</div>
											<Button
												asChild
												variant="ghost"
												size="sm"
												className="shrink-0 h-auto px-2.5 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
											>
												<Link
													to="/admin/add-product"
													search={{ productId: p.id }}
													target="_blank"
												>
													Edit{" "}
													<ExternalLink className="size-3" aria-hidden="true" />
												</Link>
											</Button>
										</div>
									))}
								</div>
							</div>
						)}

						<DialogFooter className="mt-4">
							<Button
								variant="outline"
								onClick={() => onOpenChange(false)}
								className="w-full sm:w-auto"
							>
								Understood
							</Button>
						</DialogFooter>
					</>
				) : (
					<>
						<DialogHeader>
							<DialogTitle className="text-xl">
								Are you absolutely sure?
							</DialogTitle>
							<DialogDescription className="text-slate-600 dark:text-slate-300 pt-2">
								This will permanently delete the {categoryKind}{" "}
								<strong>{category.name}</strong>. No Subcategories or products
								are attached to it.
							</DialogDescription>
						</DialogHeader>

						<DialogFooter className="mt-4">
							<Button
								variant="outline"
								onClick={() => onOpenChange(false)}
								disabled={deleteMutation.isPending}
							>
								Cancel
							</Button>
							<Button
								variant="destructive"
								onClick={() => deleteMutation.mutate(category.id)}
								disabled={deleteMutation.isPending}
							>
								{deleteMutation.isPending ? "Deleting..." : "Delete Category"}
							</Button>
						</DialogFooter>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}

function RouteComponent() {
	const { tab, mainCategoryId } = Route.useSearch();
	const activeTab = tab ?? "main";
	const activeMainCategoryId =
		activeTab === "subcategories" ? mainCategoryId : undefined;
	const navigate = Route.useNavigate();

	const [editingCategory, setEditingCategory] = useState<any>(null);
	const [isDialogOpen, setIsDialogOpen] = useState(false);
	const [deletingCategory, setDeletingCategory] =
		useState<DeletingCategoryTarget | null>(null);
	const [returnToDeleteCategory, setReturnToDeleteCategory] =
		useState<DeletingCategoryTarget | null>(null);

	const [pagination, setPagination] = useState<PaginationState>({
		pageIndex: 0,
		pageSize: 10,
	});
	const [searchInput, setSearchInput] = useState<string>("");
	const debouncedSearch = useDebounce(searchInput, 1000);
	const effectiveSearch = searchInput === "" ? "" : debouncedSearch;

	const [prevTab, setPrevTab] = useState(activeTab);
	const [prevMainCategoryId, setPrevMainCategoryId] =
		useState(activeMainCategoryId);
	const [prevSearch, setPrevSearch] = useState(effectiveSearch);

	if (activeTab !== prevTab) {
		setPrevTab(activeTab);
		setSearchInput("");
		setPagination((prev) =>
			prev.pageIndex !== 0 ? { ...prev, pageIndex: 0 } : prev,
		);
	}
	if (activeMainCategoryId !== prevMainCategoryId) {
		setPrevMainCategoryId(activeMainCategoryId);
		setPagination((prev) =>
			prev.pageIndex !== 0 ? { ...prev, pageIndex: 0 } : prev,
		);
	}
	if (effectiveSearch !== prevSearch) {
		setPrevSearch(effectiveSearch);
		setPagination((prev) =>
			prev.pageIndex !== 0 ? { ...prev, pageIndex: 0 } : prev,
		);
	}

	const [columnVisibility, setColumnVisibility] = usePersistedColumnVisibility(
		"admin:all-categories:columnVisibility",
		{ iconUrl: false },
	);

	const handleTabChange = useCallback(
		(nextTab: "main" | "subcategories", nextMainCategoryId?: string) => {
			setSearchInput("");
			setPagination((prev) =>
				prev.pageIndex !== 0 ? { ...prev, pageIndex: 0 } : prev,
			);
			navigate({
				search:
					nextTab === "subcategories"
						? {
								tab: "subcategories",
								...(nextMainCategoryId
									? { mainCategoryId: nextMainCategoryId }
									: {}),
							}
						: {},
			});
		},
		[navigate],
	);

	const handleMainCategoryFilterChange = useCallback(
		(value: string) => {
			setPagination((prev) =>
				prev.pageIndex !== 0 ? { ...prev, pageIndex: 0 } : prev,
			);
			navigate({
				search: {
					tab: "subcategories",
					...(value !== "all" ? { mainCategoryId: value } : {}),
				},
			});
		},
		[navigate],
	);

	const queryArgs = useMemo(
		() => ({
			pageIndex: pagination.pageIndex,
			pageSize: pagination.pageSize,
			globalFilter: effectiveSearch,
			kind: (activeTab === "subcategories" ? "subcategory" : "main") as
				| "main"
				| "subcategory",
			parentId: activeMainCategoryId,
		}),
		[pagination, effectiveSearch, activeTab, activeMainCategoryId],
	);

	const { data: result, refetch } = useQuery({
		...categoriesQueryOptions(queryArgs),
		placeholderData: keepPreviousData,
	});

	const { data: mainCategoriesFilterResult } = useQuery({
		...categoriesQueryOptions({
			pageIndex: 0,
			pageSize: 1000,
			globalFilter: "",
			kind: "main",
		}),
		enabled: activeTab === "subcategories",
	});

	const columns = useMemo(() => {
		const nameColumn = columnHelper.accessor("name", {
			id: "name",
			header: "Name",
			enableColumnFilter: false,
			enableHiding: false,
			cell: (info) => (
				<span className="font-medium text-slate-900 dark:text-slate-100">
					{info.getValue()}
				</span>
			),
		});

		const subcategoryCountColumn = columnHelper.accessor("subcategoryCount", {
			id: "subcategoryCount",
			header: "Subcategories",
			enableColumnFilter: false,
			cell: (info) => {
				const count = info.getValue() ?? 0;
				return (
					<Button
						type="button"
						variant="secondary"
						size="xs"
						onClick={() =>
							handleTabChange("subcategories", info.row.original.id)
						}
						className="h-auto px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300"
					>
						{count} {count === 1 ? "subcategory" : "subcategories"}
					</Button>
				);
			},
		});

		const parentNameColumn = columnHelper.accessor("parentName", {
			id: "parentName",
			header: "Main Category",
			enableColumnFilter: false,
			cell: (info) => {
				const val = info.getValue();
				if (!val) return <span className="text-slate-500">None</span>;
				return (
					<Badge
						variant="secondary"
						className="rounded-md px-2 py-1 font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800"
					>
						{val}
					</Badge>
				);
			},
		});

		const iconUrlColumn = columnHelper.accessor("iconUrl", {
			id: "iconUrl",
			header: "Icon URL",
			enableColumnFilter: false,
			cell: (info) => {
				const url = info.getValue();
				if (!url) return <span className="text-slate-500">None</span>;
				return (
					<span className="truncate max-w-50 inline-block text-slate-500">
						{url}
					</span>
				);
			},
		});

		const actionsColumn = columnHelper.display({
			id: "actions",
			size: 104,
			header: () => <div className="text-right">Actions</div>,
			enableColumnFilter: false,
			enableHiding: false,
			cell: (info) => (
				<div className="flex justify-end items-center gap-1 whitespace-nowrap">
					<Button
						variant="ghost"
						size="sm"
						className="h-8 px-2.5"
						onClick={() => {
							setEditingCategory(info.row.original);
							setIsDialogOpen(true);
						}}
					>
						Edit
					</Button>
					<DeleteIconButton
						label="Delete category"
						onClick={() =>
							setDeletingCategory({
								id: info.row.original.id,
								name: info.row.original.name,
								parentId: info.row.original.parentId,
							})
						}
					/>
				</div>
			),
		});

		return activeTab === "subcategories"
			? [nameColumn, parentNameColumn, iconUrlColumn, actionsColumn]
			: [nameColumn, subcategoryCountColumn, iconUrlColumn, actionsColumn];
	}, [activeTab, handleTabChange]);

	const table = useTable<typeof features, CategoryData>({
		features,
		data: result?.data ?? EMPTY_CATEGORIES,
		columns: columns as any,
		initialState: {
			columnPinning: { start: [], end: ["actions"] },
		},
		state: {
			pagination,
			globalFilter: effectiveSearch,
			columnVisibility,
		},
		rowCount: result?.rowCount ?? 0,
		manualPagination: true,
		manualFiltering: true,
		onPaginationChange: setPagination,
		onColumnVisibilityChange: setColumnVisibility,
	});

	const columnLabels: Record<string, string> = {
		subcategoryCount: "Subcategories",
		parentName: "Main Category",
		iconUrl: "Icon URL",
	};

	return (
		<div className="min-w-0 w-full p-4 md:p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
			<Tabs
				value={activeTab}
				onValueChange={(value) => {
					if (value === "main" || value === "subcategories") {
						handleTabChange(value);
					}
				}}
				className="mb-6"
			>
				<TabsList>
					<TabsTrigger value="main">
						Main Categories
						<Badge
							variant="secondary"
							className="px-1.5 py-0 text-xs tabular-nums"
						>
							{result?.mainCount ?? 0}
						</Badge>
					</TabsTrigger>
					<TabsTrigger value="subcategories">
						Subcategories
						<Badge
							variant="secondary"
							className="px-1.5 py-0 text-xs tabular-nums"
						>
							{result?.subcategoryCount ?? 0}
						</Badge>
					</TabsTrigger>
				</TabsList>
			</Tabs>

			<div className="mb-6 flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
					<InputGroup className="w-full md:w-64 bg-white dark:bg-slate-900">
						<InputGroupAddon>
							<Search aria-hidden="true" />
						</InputGroupAddon>
						<InputGroupInput
							type="text"
							maxLength={SEARCH_TEXT_MAX}
							value={searchInput}
							onChange={(e) => setSearchInput(e.target.value)}
							aria-label={
								activeTab === "subcategories"
									? "Search subcategories"
									: "Search main categories"
							}
							placeholder={
								activeTab === "subcategories"
									? "Search subcategories..."
									: "Search main categories..."
							}
						/>
					</InputGroup>

					{activeTab === "subcategories" && (
						<Select
							value={activeMainCategoryId ?? "all"}
							onValueChange={handleMainCategoryFilterChange}
						>
							<SelectTrigger className="w-full md:w-56 bg-white dark:bg-slate-900">
								<SelectValue placeholder="All Main Categories" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All Main Categories</SelectItem>
								{(mainCategoriesFilterResult?.data ?? []).map((mainCat) => (
									<SelectItem key={mainCat.id} value={mainCat.id}>
										{mainCat.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</div>

				<div className="flex items-center w-full justify-between gap-4 md:w-auto md:justify-normal">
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
												checked={column.getIsVisible()}
												onCheckedChange={(value) =>
													column.toggleVisibility(!!value)
												}
											>
												{columnLabels[column.id] ?? column.id}
											</DropdownMenuCheckboxItem>
										);
									})}
							</DropdownMenuContent>
						</DropdownMenu>
					</div>

					<AddCategoryDialog
						trigger={
							<Button>
								{activeTab === "subcategories"
									? "Add Subcategory"
									: "Add Main Category"}
							</Button>
						}
						mode={activeTab === "subcategories" ? "subcategory" : "main"}
						defaultParentId={activeMainCategoryId}
						categoryToEdit={editingCategory}
						isOpen={isDialogOpen}
						onOpenChange={(open) => {
							setIsDialogOpen(open);
							if (!open) {
								setEditingCategory(null);
								if (returnToDeleteCategory) {
									setDeletingCategory(returnToDeleteCategory);
									setReturnToDeleteCategory(null);
								}
							}
						}}
						onSuccess={refetch}
					/>
				</div>
			</div>

			<DeleteCategoryDialog
				category={deletingCategory}
				isOpen={!!deletingCategory}
				onOpenChange={(open) => {
					if (!open) setDeletingCategory(null);
				}}
				onSuccess={refetch}
				onEditSubcategory={(subcat) => {
					setReturnToDeleteCategory(deletingCategory);
					setDeletingCategory(null);
					setEditingCategory(subcat);
					setIsDialogOpen(true);
				}}
			/>

			<AdminDataTable
				table={table}
				emptyMessage={
					activeTab === "subcategories"
						? "No subcategories found."
						: "No main categories found."
				}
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
		</div>
	);
}
