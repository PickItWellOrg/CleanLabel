import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import { Heart, Search, SearchX, X } from "lucide-react";
import { useState } from "react";
import { ProductCard } from "#/components/home/product-card";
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
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "#/components/ui/input-group";
import { Skeleton } from "#/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { buildSeoHead } from "#/lib/seo";
import { m } from "#/paraglide/messages.js";
import { userFavoriteProductsQueryOptions } from "#/queries/profile-queries";

export const Route = createFileRoute("/_protected/app/favorites")({
	head: () =>
		buildSeoHead({
			title: m.app_favorites_meta_title(),
			noindex: true,
		}),
	component: FavoritesPage,
});

type ScoreFilter = "all" | "gold" | "silver" | "bronze";

function getScoreFilterOptions(): Array<{ value: ScoreFilter; label: string }> {
	return [
		{ value: "all", label: m.favorites_filter_all() },
		{ value: "gold", label: "Gold" },
		{ value: "silver", label: "Silver" },
		{ value: "bronze", label: "Bronze" },
	];
}

const SKELETON_KEYS = [
	"fav-sk-1",
	"fav-sk-2",
	"fav-sk-3",
	"fav-sk-4",
	"fav-sk-5",
	"fav-sk-6",
	"fav-sk-7",
	"fav-sk-8",
	"fav-sk-9",
	"fav-sk-10",
];

function FavoritesPage() {
	const { session } = useRouteContext({ from: "/_protected" });
	const [searchQuery, setSearchQuery] = useState("");
	const [scoreFilter, setScoreFilter] = useState<ScoreFilter>("all");
	const scoreFilterOptions = getScoreFilterOptions();

	const { data: favorites, isPending } = useQuery({
		...userFavoriteProductsQueryOptions(),
		enabled: Boolean(session.user),
	});

	const normalizedQuery = searchQuery.trim().toLowerCase();
	const hasActiveFilters = normalizedQuery.length > 0 || scoreFilter !== "all";

	const filteredFavorites =
		favorites?.filter((product) => {
			if (scoreFilter !== "all" && product.score !== scoreFilter) {
				return false;
			}
			if (!normalizedQuery) return true;

			const matchesName = product.name.toLowerCase().includes(normalizedQuery);
			const matchesBrand = product.brand
				?.toLowerCase()
				.includes(normalizedQuery);
			const matchesStore = product.stores?.some((s) =>
				s.name.toLowerCase().includes(normalizedQuery),
			);

			return Boolean(matchesName || matchesBrand || matchesStore);
		}) ?? [];

	const clearFilters = () => {
		setSearchQuery("");
		setScoreFilter("all");
	};

	return (
		<div className="bg-[#FAF8F5] dark:bg-[#0E1612]">
			{/* Deep Botanical Forest Header */}
			<section className="relative overflow-hidden bg-[#1B4332] text-[#FBF4E6] rounded-b-[1.75rem] md:rounded-b-[2.25rem] shadow-[0_12px_32px_rgba(27,67,50,0.16)]">
				<div
					className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(251,244,230,0.1),transparent_58%)]"
					aria-hidden="true"
				/>

				<div className="relative z-10 max-w-5xl mx-auto px-4 md:px-6 pt-8 pb-6 md:pt-10 md:pb-8">
					<div className="max-w-2xl">
						<h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-[#FCE8C6] text-balance">
							{m.favorites_title()}
						</h1>
						<p className="mt-1.5 text-sm md:text-base text-[#FCE8C6]/80 font-medium">
							{m.favorites_subtitle()}
						</p>
					</div>

					{/* Pill Search Input */}
					<form onSubmit={(e) => e.preventDefault()} className="mt-5 max-w-xl">
						<InputGroup className="h-11 md:h-12 rounded-full bg-white dark:bg-[#16221C] border-[#EAE4D7]/80 dark:border-[#2C4035] shadow-[0_8px_24px_rgba(11,31,22,0.2)] overflow-hidden has-[[data-slot=input-group-control]:focus-visible]:border-[#FCE8C6]/70 has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-[#FCE8C6]/70">
							<InputGroupAddon
								align="inline-start"
								className="pl-4 pr-0.5 text-[#687069] dark:text-[#9AA89E]"
							>
								<Search
									className="size-4.5"
									strokeWidth={2}
									aria-hidden="true"
								/>
							</InputGroupAddon>
							<InputGroupInput
								type="search"
								name="q"
								enterKeyHint="search"
								placeholder={m.favorites_search_placeholder()}
								value={searchQuery}
								onChange={(e) => setSearchQuery(e.target.value)}
								aria-label={m.favorites_search_aria()}
								className="h-full text-base pointer-fine:md:text-[15px] text-[#1B3328] dark:text-[#EDF2EE] placeholder:text-[#7D857E] dark:placeholder:text-[#8E9B92] [&::-webkit-search-cancel-button]:hidden"
							/>
							{searchQuery.length > 0 && (
								<InputGroupAddon align="inline-end" className="pr-3">
									<InputGroupButton
										type="button"
										size="icon-sm"
										onClick={() => setSearchQuery("")}
										aria-label={m.favorites_clear_search()}
										className="rounded-full text-[#7D857E] hover:text-[#1B3328] hover:bg-[#FAF8F5] dark:hover:bg-[#1E2E26]"
									>
										<X className="size-4" aria-hidden="true" />
									</InputGroupButton>
								</InputGroupAddon>
							)}
						</InputGroup>
					</form>

					{/* Score Filter Pills */}
					{favorites && favorites.length > 0 && (
						<ToggleGroup
							type="single"
							value={scoreFilter}
							spacing={2}
							aria-label={m.favorites_filter_legend()}
							onValueChange={(val) => {
								if (val) setScoreFilter(val as ScoreFilter);
							}}
							className="mt-4 flex-wrap gap-2"
						>
							{scoreFilterOptions.map((option) => (
								<ToggleGroupItem
									key={option.value}
									value={option.value}
									className="h-auto min-h-8 px-3.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer bg-[#FBF4E6]/12 text-[#FCE8C6] border-[#FBF4E6]/20 hover:bg-[#FBF4E6]/20 hover:text-[#FCE8C6] data-[state=on]:bg-[#FCE8C6] data-[state=on]:text-[#1B4332] data-[state=on]:border-[#FCE8C6] data-[state=on]:font-bold data-[state=on]:shadow-xs data-[state=on]:hover:bg-[#FCE8C6] data-[state=on]:hover:text-[#1B4332]"
								>
									{option.label}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					)}
				</div>
			</section>

			{/* Main Content */}
			<main className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-9">
				<section aria-labelledby="favorites-list-heading">
					<div className="flex items-baseline justify-between gap-3 mb-4 md:mb-5">
						<h2
							id="favorites-list-heading"
							className="text-lg md:text-xl font-bold tracking-tight text-[#1B3328] dark:text-[#FBF4E6]"
						>
							{hasActiveFilters
								? m.favorites_matching_heading()
								: m.favorites_saved_heading()}
						</h2>
						{!isPending && (
							<Badge
								variant="secondary"
								className="rounded-full bg-[#E3EDE7] dark:bg-[#1E3A2C] text-[#1B4332] dark:text-[#CBE3D4] px-2.5 py-1 text-xs font-semibold tabular-nums shrink-0"
							>
								{m.common_products_count({
									count: filteredFavorites.length,
								})}
							</Badge>
						)}
					</div>

					{isPending ? (
						<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 md:gap-5">
							{SKELETON_KEYS.map((key) => (
								<Skeleton key={key} className="aspect-4/5 rounded-2xl" />
							))}
						</div>
					) : filteredFavorites.length > 0 ? (
						<div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 md:gap-5">
							{filteredFavorites.map((product) => (
								<ProductCard key={product.id} product={product} />
							))}
						</div>
					) : favorites && favorites.length > 0 ? (
						<Card className="py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)]">
							<Empty className="py-16 px-4 md:py-16 gap-5">
								<EmptyHeader>
									<EmptyMedia
										variant="icon"
										className="size-12 rounded-full bg-[#F3EFE6] dark:bg-[#1E2C25] text-[#5C665E] dark:text-[#9AA89E] mb-1 [&_svg:not([class*='size-'])]:size-5"
									>
										<SearchX className="size-5" aria-hidden="true" />
									</EmptyMedia>
									<EmptyTitle className="text-lg font-bold text-[#1B3328] dark:text-[#EDF2EE]">
										{m.favorites_no_match_title()}
									</EmptyTitle>
									<EmptyDescription className="text-sm text-[#5C665E] dark:text-[#9AA89E]">
										{m.favorites_no_match_desc()}
									</EmptyDescription>
								</EmptyHeader>
								<EmptyContent>
									<Button
										type="button"
										onClick={clearFilters}
										className="h-auto px-4 py-2 rounded-full bg-[#1B4332] text-[#FCE8C6] text-xs font-bold hover:bg-[#245540]"
									>
										{m.favorites_clear_filters()}
									</Button>
								</EmptyContent>
							</Empty>
						</Card>
					) : (
						<Card className="py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)]">
							<Empty className="py-16 px-4 md:py-16 gap-5">
								<EmptyHeader className="max-w-md">
									<EmptyMedia
										variant="icon"
										className="size-12 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/50 text-rose-600 dark:text-rose-300 mb-1 [&_svg:not([class*='size-'])]:size-5"
									>
										<Heart className="size-5" aria-hidden="true" />
									</EmptyMedia>
									<EmptyTitle className="text-lg font-bold text-[#1B3328] dark:text-[#EDF2EE]">
										{m.favorites_empty_title()}
									</EmptyTitle>
									<EmptyDescription className="text-sm text-[#5C665E] dark:text-[#9AA89E]">
										{m.favorites_empty_desc()}
									</EmptyDescription>
								</EmptyHeader>
								<EmptyContent>
									<Button
										asChild
										className="h-auto px-5 py-2.5 rounded-full bg-[#1B4332] text-[#FCE8C6] text-xs font-bold hover:bg-[#245540]"
									>
										<Link to="/app/search">{m.favorites_browse_cta()}</Link>
									</Button>
								</EmptyContent>
							</Empty>
						</Card>
					)}
				</section>
			</main>
		</div>
	);
}
