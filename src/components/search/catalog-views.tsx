import { ChevronRight, SearchX } from "lucide-react";
import type * as React from "react";
import { CategoryIcon } from "#/components/categories/category-icon";
import { ProductCard, type StoreInfo } from "#/components/home/product-card";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Spinner } from "#/components/ui/spinner";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export type ScoreFilterValue = "gold" | "silver" | "bronze" | "none";

export const FILTER_TRIGGER_ACTIVE_CLASS =
	"bg-accent/75 border-ring/40 text-accent-foreground font-semibold hover:bg-accent hover:text-accent-foreground";

export const FILTER_TRIGGER_INACTIVE_CLASS =
	"bg-card border-border text-foreground hover:border-brand-ochre/50 hover:bg-card hover:text-foreground";

export type CatalogProductResult = {
	product: {
		id: string;
		name: string;
		brand?: string;
		score?: string | null;
		imageFrontUrl: string | null;
		imageFrontThumbhash?: string | null;
		ingredientIds?: string[];
		stores?: StoreInfo[] | null;
	};
	storeName: string | null;
	stores: StoreInfo[];
};

export type CatalogCategorySection = {
	category: {
		id: string;
		name: string;
		iconUrl: string | null;
	};
	totalCount: number;
	products: CatalogProductResult[];
};

type ScoreFilterSelectProps = {
	value?: ScoreFilterValue;
	onChange: (value: ScoreFilterValue | undefined) => void;
	className?: string;
};

export function ScoreFilterSelect({
	value,
	onChange,
	className,
}: ScoreFilterSelectProps) {
	return (
		<Select
			value={value || "all"}
			onValueChange={(val) =>
				onChange(val === "all" ? undefined : (val as ScoreFilterValue))
			}
		>
			<SelectTrigger
				aria-label={m.search_score_filter_aria()}
				className={cn(
					"w-full sm:w-auto sm:min-w-33 h-10 data-[size=default]:h-10 pointer-coarse:h-11 pointer-coarse:data-[size=default]:h-11 rounded-xl text-[13px] shadow-none transition-colors cursor-pointer",
					value ? FILTER_TRIGGER_ACTIVE_CLASS : FILTER_TRIGGER_INACTIVE_CLASS,
					className,
				)}
			>
				<SelectValue placeholder={m.search_score_placeholder()} />
			</SelectTrigger>
			<SelectContent className="rounded-xl border-border bg-popover">
				<SelectItem value="all">{m.search_any_score()}</SelectItem>
				<SelectItem value="gold">Gold</SelectItem>
				<SelectItem value="silver">Silver</SelectItem>
				<SelectItem value="bronze">Bronze</SelectItem>
				<SelectItem value="none">{m.common_unrated()}</SelectItem>
			</SelectContent>
		</Select>
	);
}

type CategorySectionsViewProps = {
	sections: CatalogCategorySection[];
	onSelectCategory: (categoryId: string) => void;
};

export function CategorySectionsView({
	sections,
	onSelectCategory,
}: CategorySectionsViewProps) {
	return (
		<div className="flex flex-col gap-9">
			{sections.map((section, sectionIndex) => {
				const hasMoreInCategory = section.totalCount > section.products.length;

				return (
					<section
						key={section.category.id}
						aria-labelledby={`cat-section-${section.category.id}`}
						className={
							sectionIndex > 0
								? "catalog-section-deferred -mx-2 px-2 -my-2 py-2"
								: undefined
						}
					>
						<div className="flex items-center justify-between gap-3 mb-3.5 pb-2 border-b border-border/80">
							<div className="flex items-center gap-2.5 min-w-0">
								<CategoryIcon
									name={section.category.name}
									iconUrl={section.category.iconUrl}
									className="w-9 h-9"
								/>
								<h2
									id={`cat-section-${section.category.id}`}
									className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate"
								>
									{section.category.name}
								</h2>
								<Badge
									variant="secondary"
									className="rounded-full bg-secondary text-muted-foreground px-2 py-0.5 text-[11px] font-bold tabular-nums shrink-0"
								>
									{section.totalCount}
								</Badge>
							</div>

							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() => onSelectCategory(section.category.id)}
								className="h-auto gap-1 px-2 py-1 text-xs sm:text-sm font-semibold text-brand-link hover:text-primary hover:bg-accent/50 shrink-0"
							>
								<span>
									{hasMoreInCategory
										? m.search_view_all_count({ count: section.totalCount })
										: m.search_open()}
								</span>
								<ChevronRight className="size-3.5" aria-hidden="true" />
							</Button>
						</div>

						<div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 md:gap-5">
							{section.products.map((result, productIndex) => (
								<ProductCard
									key={result.product.id}
									product={{
										...result.product,
										storeName: result.storeName,
										stores: result.stores,
									}}
									imagePriority={
										sectionIndex === 0
											? productIndex === 0
												? "high"
												: productIndex < 4
													? "eager"
													: "lazy"
											: "lazy"
									}
								/>
							))}
						</div>
					</section>
				);
			})}
		</div>
	);
}

type PaginatedProductsGridProps = {
	products: CatalogProductResult[];
	totalCount: number;
	hasNextPage?: boolean;
	isFetchingNextPage?: boolean;
	onFetchNextPage: () => void;
};

const GRID_CHUNK_SIZE = 12;

export function PaginatedProductsGrid({
	products,
	totalCount,
	hasNextPage,
	isFetchingNextPage,
	onFetchNextPage,
}: PaginatedProductsGridProps) {
	const productChunks: CatalogProductResult[][] = [];
	if (products.length > GRID_CHUNK_SIZE) {
		for (let i = 0; i < products.length; i += GRID_CHUNK_SIZE) {
			productChunks.push(products.slice(i, i + GRID_CHUNK_SIZE));
		}
	}

	return (
		<>
			{productChunks.length > 0 ? (
				<div className="flex flex-col gap-3.5 md:gap-5">
					{productChunks.map((chunk, chunkIndex) => (
						<div
							key={chunk[0]?.product.id ?? chunkIndex}
							className={cn(
								"grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 md:gap-5",
								chunkIndex > 0 &&
									"catalog-grid-chunk-deferred -mx-2 px-2 -my-2 py-2",
							)}
						>
							{chunk.map((result, itemIndex) => (
								<ProductCard
									key={result.product.id}
									product={{
										...result.product,
										storeName: result.storeName,
										stores: result.stores,
									}}
									imagePriority={
										chunkIndex === 0
											? itemIndex === 0
												? "high"
												: itemIndex < 4
													? "eager"
													: "lazy"
											: "lazy"
									}
								/>
							))}
						</div>
					))}
				</div>
			) : (
				<div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5 md:gap-5">
					{products.map((result, index) => (
						<ProductCard
							key={result.product.id}
							product={{
								...result.product,
								storeName: result.storeName,
								stores: result.stores,
							}}
							imagePriority={
								index === 0 ? "high" : index < 4 ? "eager" : "lazy"
							}
						/>
					))}
				</div>
			)}

			{hasNextPage && (
				<div className="mt-8 flex flex-col items-center gap-2">
					<Button
						type="button"
						variant="outline"
						onClick={onFetchNextPage}
						disabled={isFetchingNextPage}
						className="h-auto min-h-10 px-5 py-2 rounded-full bg-card border-border text-sm font-semibold text-primary hover:border-ring hover:bg-accent/50 hover:text-accent-foreground shadow-none"
					>
						{isFetchingNextPage && <Spinner aria-hidden="true" />}
						<span>
							{isFetchingNextPage
								? m.common_loading_more()
								: m.search_load_more({
										loaded: products.length,
										total: totalCount,
									})}
						</span>
					</Button>
				</div>
			)}
		</>
	);
}

export function ProductsLoadError({ onRetry }: { onRetry: () => void }) {
	return (
		<div className="flex flex-col items-center gap-4 py-16 text-center">
			<p role="alert" className="text-sm text-muted-foreground">
				{m.errors_generic()}
			</p>
			<Button type="button" onClick={onRetry}>
				{m.error_boundary_retry()}
			</Button>
		</div>
	);
}

type EmptyProductsStateProps = {
	icon?: React.ReactNode;
	title?: string;
	description?: string;
	actionLabel?: string;
	onAction?: () => void;
};

export function EmptyProductsState({
	icon,
	title,
	description,
	actionLabel,
	onAction,
}: EmptyProductsStateProps) {
	const resolvedTitle = title ?? m.search_empty_title();
	const resolvedDescription = description ?? m.search_empty_desc();
	const resolvedActionLabel = actionLabel ?? m.common_clear_all_filters();

	return (
		<Card className="py-0 gap-0 rounded-2xl bg-card border-border shadow-card">
			<Empty className="py-16 px-4 md:py-16 md:px-4 gap-5">
				<EmptyHeader>
					<EmptyMedia
						variant="icon"
						className="size-12 rounded-full bg-muted text-muted-foreground mb-1 [&_svg:not([class*='size-'])]:size-5"
					>
						{icon ?? <SearchX className="size-5" aria-hidden="true" />}
					</EmptyMedia>
					<EmptyTitle className="text-lg font-bold text-foreground">
						{resolvedTitle}
					</EmptyTitle>
					<EmptyDescription className="text-sm text-muted-foreground">
						{resolvedDescription}
					</EmptyDescription>
				</EmptyHeader>
				{onAction && (
					<EmptyContent>
						<Button
							type="button"
							onClick={onAction}
							className="h-auto px-4 py-2 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90"
						>
							{resolvedActionLabel}
						</Button>
					</EmptyContent>
				)}
			</Empty>
		</Card>
	);
}
