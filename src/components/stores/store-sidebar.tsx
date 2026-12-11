import { ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import type * as React from "react";
import { CategoryIcon } from "#/components/categories/category-icon";
import type { CategoryItem } from "#/components/search/category-sidebar";
import { StoreAvatar } from "#/components/stores/store-avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "#/components/ui/collapsible";
import { Separator } from "#/components/ui/separator";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export type StoreItem = {
	id: string;
	name: string;
	logoUrl?: string | null;
	productCount?: number | null;
};

export type StoreCategoriesData = {
	categories: CategoryItem[];
	counts: Map<string, number>;
	isLoading: boolean;
};

type StoreNavListProps = {
	stores: StoreItem[];
	selectedStoreId?: string;
	expandedStoreIds: ReadonlySet<string>;
	storeCategoriesByStoreId: ReadonlyMap<string, StoreCategoriesData>;
	activeParentCategoryId?: string;
	onSelectAllStores: () => void;
	onSelectStore: (storeId: string) => void;
	onToggleStoreExpand: (storeId: string, open: boolean) => void;
	onSelectCategory: (storeId: string, categoryId: string) => void;
};

export function StoreNavList({
	stores,
	selectedStoreId,
	expandedStoreIds,
	storeCategoriesByStoreId,
	activeParentCategoryId,
	onSelectAllStores,
	onSelectStore,
	onToggleStoreExpand,
	onSelectCategory,
}: StoreNavListProps) {
	const isAllSelected = !selectedStoreId;

	return (
		<nav aria-label={m.stores_nav_aria()} className="flex flex-col gap-1">
			<Button
				type="button"
				variant="ghost"
				onClick={onSelectAllStores}
				aria-current={isAllSelected ? "page" : undefined}
				className={cn(
					"h-auto w-full justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm transition-colors",
					isAllSelected
						? "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground font-bold"
						: "text-foreground font-semibold hover:bg-secondary/80 hover:text-foreground",
				)}
			>
				<span className="flex items-center gap-2.5 min-w-0">
					<span
						className={cn(
							"w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border",
							isAllSelected
								? "bg-card/80 border-primary/20 text-accent-foreground"
								: "bg-background border-border text-muted-foreground",
						)}
					>
						<LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
					</span>
					<span className="truncate">{m.common_all_stores_title()}</span>
				</span>
				<Badge
					variant="secondary"
					className={cn(
						"min-w-6 px-1.5 py-0.5 text-[11px] font-bold rounded-full tabular-nums shrink-0",
						isAllSelected
							? "bg-card/90 text-accent-foreground"
							: "bg-secondary text-muted-foreground",
					)}
				>
					{stores.length}
				</Badge>
			</Button>

			<Separator className="my-1.5 bg-border/80" />

			{stores.length === 0 ? (
				<p className="px-3 py-4 text-xs text-muted-foreground">
					{m.stores_none_available()}
				</p>
			) : (
				<ul className="flex flex-col gap-1">
					{stores.map((store) => {
						const count = store.productCount ?? 0;
						const isSelected = selectedStoreId === store.id;
						const storeCategoryData = storeCategoriesByStoreId.get(store.id);
						const storeCategories = storeCategoryData?.categories ?? [];
						const storeCategoryCounts =
							storeCategoryData?.counts ?? new Map<string, number>();
						const isLoadingStoreCategories =
							storeCategoryData?.isLoading ?? false;
						const canExpand =
							count > 0 || (isSelected && storeCategories.length > 0);
						const isExpanded = canExpand && expandedStoreIds.has(store.id);
						const isStoreDirectlySelected =
							isSelected && !activeParentCategoryId;

						const rowContent = (
							<>
								<span className="flex items-center gap-2.5 min-w-0">
									<StoreAvatar
										name={store.name}
										logoUrl={store.logoUrl}
										size="sm"
										className="w-7 h-7"
									/>
									<span className="truncate leading-snug">{store.name}</span>
								</span>

								<Badge
									variant="secondary"
									className={cn(
										"min-w-5.5 px-1.5 py-0.5 text-[11px] font-bold rounded-full tabular-nums shrink-0",
										isStoreDirectlySelected
											? "bg-card/90 text-accent-foreground"
											: "bg-secondary text-muted-foreground",
									)}
								>
									{count}
								</Badge>
							</>
						);

						const rowContainerClass = cn(
							"flex items-center rounded-xl transition-colors",
							isStoreDirectlySelected
								? "bg-accent text-accent-foreground"
								: isSelected
									? "bg-secondary/70 text-foreground"
									: "text-foreground hover:bg-secondary/70",
						);

						const rowFontWeightClass = isStoreDirectlySelected
							? "font-bold"
							: isSelected
								? "font-semibold"
								: "font-medium";

						return (
							<li key={store.id} className="flex flex-col">
								{canExpand ? (
									<Collapsible
										open={isExpanded}
										onOpenChange={(open) => onToggleStoreExpand(store.id, open)}
									>
										<div className={rowContainerClass}>
											<Button
												type="button"
												variant="ghost"
												onClick={() => onSelectStore(store.id)}
												aria-current={
													isStoreDirectlySelected ? "page" : undefined
												}
												className={cn(
													"flex-1 min-w-0 h-auto justify-between gap-2 pl-2.5 pr-1.5 py-2 rounded-xl text-left text-[13.5px] transition-colors hover:bg-transparent dark:hover:bg-transparent hover:text-inherit",
													rowFontWeightClass,
												)}
											>
												{rowContent}
											</Button>
											<CollapsibleTrigger asChild>
												<Button
													type="button"
													variant="ghost"
													aria-label={m.stores_aisles_aria({
														store: store.name,
													})}
													className={cn(
														"h-auto min-w-7 min-h-7 pointer-coarse:min-w-10 pointer-coarse:min-h-10 p-1 mr-1 rounded-lg shrink-0 hover:bg-black/5 dark:hover:bg-white/10",
														isStoreDirectlySelected
															? "text-accent-foreground hover:text-accent-foreground"
															: "text-muted-foreground hover:text-foreground",
													)}
												>
													{isExpanded ? (
														<ChevronDown
															className="size-3.5"
															aria-hidden="true"
														/>
													) : (
														<ChevronRight
															className="size-3.5"
															aria-hidden="true"
														/>
													)}
												</Button>
											</CollapsibleTrigger>
										</div>
										<CollapsibleContent>
											<ul className="mt-1 ml-4 pl-3 border-l border-border flex flex-col gap-0.5">
												{isLoadingStoreCategories &&
												storeCategories.length === 0 ? (
													<li className="px-2.5 py-1.5 text-xs text-muted-foreground">
														{m.stores_loading_aisles()}
													</li>
												) : storeCategories.length === 0 ? (
													<li className="px-2.5 py-1.5 text-xs text-muted-foreground">
														{m.stores_no_matching_aisles()}
													</li>
												) : (
													storeCategories.map((cat) => {
														const isCatSelected =
															isSelected && activeParentCategoryId === cat.id;
														const catCount =
															storeCategoryCounts.get(cat.id) ?? 0;

														return (
															<li key={cat.id}>
																<Button
																	type="button"
																	variant="ghost"
																	onClick={() =>
																		onSelectCategory(store.id, cat.id)
																	}
																	aria-current={
																		isCatSelected ? "page" : undefined
																	}
																	className={cn(
																		"h-auto w-full justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-[13px] transition-colors",
																		isCatSelected
																			? "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground font-bold"
																			: "text-muted-foreground font-medium hover:text-foreground hover:bg-secondary/60",
																	)}
																>
																	<span className="flex items-center gap-2 min-w-0">
																		<CategoryIcon
																			name={cat.name}
																			iconUrl={cat.iconUrl}
																			className="w-5 h-5"
																		/>
																		<span className="truncate leading-snug">
																			{cat.name}
																		</span>
																	</span>
																	<span
																		className={cn(
																			"text-[11px] font-semibold tabular-nums shrink-0",
																			isCatSelected
																				? "text-accent-foreground"
																				: "text-muted-foreground",
																		)}
																	>
																		{catCount}
																	</span>
																</Button>
															</li>
														);
													})
												)}
											</ul>
										</CollapsibleContent>
									</Collapsible>
								) : (
									<Button
										type="button"
										variant="ghost"
										onClick={() => onSelectStore(store.id)}
										aria-current={isStoreDirectlySelected ? "page" : undefined}
										className={cn(
											"h-auto w-full justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[13.5px] transition-colors",
											rowFontWeightClass,
											isStoreDirectlySelected
												? "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
												: isSelected
													? "bg-secondary/70 text-foreground hover:bg-secondary hover:text-foreground"
													: "text-foreground hover:bg-secondary/70 hover:text-foreground",
										)}
									>
										{rowContent}
									</Button>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</nav>
	);
}

type MobileStoreDrawerProps = {
	id?: string;
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	trigger?: React.ReactNode;
	stores: StoreItem[];
	selectedStoreId?: string;
	expandedStoreIds: ReadonlySet<string>;
	storeCategoriesByStoreId: ReadonlyMap<string, StoreCategoriesData>;
	activeParentCategoryId?: string;
	onSelectAllStores: () => void;
	onSelectStore: (storeId: string) => void;
	onToggleStoreExpand: (storeId: string, open: boolean) => void;
	onSelectCategory: (storeId: string, categoryId: string) => void;
};

export function MobileStoreDrawer({
	id,
	isOpen,
	onOpenChange,
	trigger,
	stores,
	selectedStoreId,
	expandedStoreIds,
	storeCategoriesByStoreId,
	activeParentCategoryId,
	onSelectAllStores,
	onSelectStore,
	onToggleStoreExpand,
	onSelectCategory,
}: MobileStoreDrawerProps) {
	const selectedStore = selectedStoreId
		? stores.find((s) => s.id === selectedStoreId)
		: undefined;

	return (
		<Sheet open={isOpen} onOpenChange={onOpenChange}>
			{trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
			<SheetContent
				id={id}
				side="left"
				className="w-[min(21rem,84dvw)] sm:max-w-84 p-0 gap-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border"
			>
				<SheetHeader className="px-4 py-3.5 pr-12 border-b border-sidebar-border text-left gap-0.5 shrink-0">
					<SheetTitle className="text-base font-bold tracking-tight text-sidebar-foreground">
						{m.nav_stores()}
					</SheetTitle>
					<SheetDescription className="text-[11px] text-muted-foreground">
						{m.stores_drawer_subtitle()}
					</SheetDescription>
				</SheetHeader>

				<div
					className={cn(
						"flex-1 min-h-0 overflow-y-auto px-3 pt-3",
						selectedStore
							? "pb-3"
							: "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
					)}
				>
					<StoreNavList
						stores={stores}
						selectedStoreId={selectedStoreId}
						expandedStoreIds={expandedStoreIds}
						storeCategoriesByStoreId={storeCategoriesByStoreId}
						activeParentCategoryId={activeParentCategoryId}
						onSelectAllStores={() => {
							onSelectAllStores();
							onOpenChange(false);
						}}
						onSelectStore={(storeId) => {
							onSelectStore(storeId);
							onOpenChange(false);
						}}
						onToggleStoreExpand={onToggleStoreExpand}
						onSelectCategory={(storeId, categoryId) => {
							onSelectCategory(storeId, categoryId);
							onOpenChange(false);
						}}
					/>
				</div>

				{selectedStore && (
					<SheetFooter className="px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-sidebar-border bg-background shrink-0">
						<Button
							type="button"
							onClick={() => onOpenChange(false)}
							className="w-full h-10 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
						>
							{m.stores_drawer_show_store({ store: selectedStore.name })}
						</Button>
					</SheetFooter>
				)}
			</SheetContent>
		</Sheet>
	);
}
