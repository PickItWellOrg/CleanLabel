import { Link } from "@tanstack/react-router";
import {
	AlertTriangle,
	ChevronDown,
	ChevronRight,
	Heart,
	Package,
	Store,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	useFavoritesActions,
	useHasExcludedIngredient,
	useIsProductFavorited,
} from "#/components/app/user-product-preferences";
import { StoreAvatar } from "#/components/stores/store-avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { ProductImage } from "#/components/ui/product-image";
import { ScoreBadge } from "#/components/ui/score-badge";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export type StoreInfo = {
	id?: string;
	name: string;
	logoUrl?: string | null;
};

type ProductCardProps = {
	product: {
		id: string;
		name: string;
		score?: string | null;
		imageFrontUrl: string | null;
		imageFrontThumbhash?: string | null;
		storeName?: string | null;
		stores?: StoreInfo[] | null;
		ingredientIds?: string[];
	};
	imagePriority?: "high" | "eager" | "lazy";
};

function StoreChip({
	store,
	className,
}: {
	store: StoreInfo;
	className?: string;
}) {
	return (
		<Badge
			variant="outline"
			className={cn(
				"gap-1.5 bg-secondary text-foreground/85 px-2 py-0.5 text-[11px] font-semibold border-border max-w-[116px]",
				className,
			)}
		>
			<StoreAvatar
				name={store.name}
				logoUrl={store.logoUrl}
				size="xs"
				className="size-3.5 text-[7px]"
			/>
			<span className="truncate">{store.name}</span>
		</Badge>
	);
}

function MultiStoreBadge({ storesList }: { storesList: StoreInfo[] }) {
	const [hasInteracted, setHasInteracted] = useState(false);
	const [isPopoverOpen, setIsPopoverOpen] = useState(false);
	const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const restoreFocusRef = useRef(false);

	const showPlusMore = storesList.length > 2;

	const handlePointerEnter = (e: React.PointerEvent) => {
		if (e.pointerType !== "mouse") return;
		if (closeTimerRef.current) {
			clearTimeout(closeTimerRef.current);
			closeTimerRef.current = null;
		}
		if (!hasInteracted) {
			setHasInteracted(true);
		}
		setIsPopoverOpen(true);
	};

	const handlePointerLeave = (e: React.PointerEvent) => {
		if (e.pointerType !== "mouse") return;
		closeTimerRef.current = setTimeout(() => {
			setIsPopoverOpen(false);
		}, 150);
	};

	const handleFocus = () => {
		if (!hasInteracted) {
			restoreFocusRef.current = true;
			setHasInteracted(true);
		}
	};

	const handleTriggerClick = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		if (!hasInteracted) {
			setHasInteracted(true);
			setIsPopoverOpen(true);
			return;
		}
		setIsPopoverOpen((prev) => !prev);
	};

	useEffect(() => {
		if (hasInteracted && restoreFocusRef.current) {
			restoreFocusRef.current = false;
			triggerRef.current?.focus();
		}
	}, [hasInteracted]);

	useEffect(() => {
		return () => {
			if (closeTimerRef.current) {
				clearTimeout(closeTimerRef.current);
			}
		};
	}, []);

	const triggerButton = (
		<button
			ref={triggerRef}
			type="button"
			onClick={handleTriggerClick}
			onPointerEnter={handlePointerEnter}
			onPointerLeave={handlePointerLeave}
			onFocus={handleFocus}
			aria-haspopup={!hasInteracted ? "dialog" : undefined}
			aria-expanded={!hasInteracted ? false : undefined}
			className="inline-flex flex-wrap items-center gap-1 cursor-pointer group/store-badge focus:outline-none p-0 text-left bg-transparent border-0"
		>
			<StoreChip store={storesList[0]} />

			{showPlusMore ? (
				<Badge
					variant="outline"
					className={cn(
						"gap-0.5 text-[11px] font-semibold transition-all duration-200 select-none",
						isPopoverOpen
							? "bg-primary text-primary-foreground border-primary shadow-xs"
							: "bg-accent text-accent-foreground border-primary/20 hover:bg-accent/80",
					)}
				>
					<span>+{storesList.length - 1}</span>
					<ChevronDown
						className={cn(
							"size-3 transition-transform duration-200",
							isPopoverOpen && "rotate-180",
						)}
						aria-hidden="true"
					/>
				</Badge>
			) : (
				<StoreChip store={storesList[1]} />
			)}
		</button>
	);

	if (!hasInteracted) {
		return <div className="flex items-center">{triggerButton}</div>;
	}

	return (
		<div className="flex items-center">
			<Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
				<PopoverTrigger asChild>{triggerButton}</PopoverTrigger>

				<PopoverContent
					align="start"
					side="top"
					sideOffset={6}
					onPointerEnter={handlePointerEnter}
					onPointerLeave={handlePointerLeave}
					onClick={(e) => {
						e.stopPropagation();
					}}
					className="w-60 p-0 rounded-2xl shadow-xl border border-border bg-popover/95 backdrop-blur-md overflow-hidden z-50"
				>
					<div className="px-3.5 py-2.5 bg-background border-b border-border flex items-center justify-between">
						<div className="flex items-center gap-2">
							<div className="w-5 h-5 rounded-full bg-accent flex items-center justify-center text-accent-foreground">
								<Store className="w-3 h-3" />
							</div>
							<span className="text-xs font-semibold text-foreground">
								{m.product_card_available_stores()}
							</span>
						</div>
						<Badge
							variant="secondary"
							className="text-[10px] font-bold px-1.5 py-0.5 bg-accent text-accent-foreground tabular-nums"
						>
							{storesList.length}
						</Badge>
					</div>

					<div className="p-1.5 max-h-56 overflow-y-auto space-y-0.5">
						{storesList.map((s, idx) => {
							const storeKey = s.id || `${s.name}-${idx}`;
							const storeRow = (
								<div className="flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-background transition-colors group/store">
									<div className="flex items-center gap-2.5 min-w-0">
										<StoreAvatar name={s.name} logoUrl={s.logoUrl} size="xs" />
										<span className="truncate">{s.name}</span>
									</div>
									{s.id && (
										<ChevronRight className="w-3.5 h-3.5 text-muted-foreground opacity-0 -translate-x-1 group-hover/store:opacity-100 group-hover/store:translate-x-0 transition-all shrink-0" />
									)}
								</div>
							);

							if (s.id) {
								return (
									<Link
										key={storeKey}
										to="/app/stores"
										search={{ storeId: s.id }}
										onClick={(e) => {
											e.stopPropagation();
											setIsPopoverOpen(false);
										}}
										className="block"
									>
										{storeRow}
									</Link>
								);
							}

							return <div key={storeKey}>{storeRow}</div>;
						})}
					</div>

					<div className="px-3 py-1.5 bg-background border-t border-border text-[10px] text-muted-foreground flex items-center justify-between">
						<span>{m.product_card_tap_store()}</span>
						<span className="hidden sm:inline">
							{m.product_card_esc_close()}
						</span>
					</div>
				</PopoverContent>
			</Popover>
		</div>
	);
}

function ProductFavoriteButton({ productId }: { productId: string }) {
	const { isSignedIn, toggleFavorite } = useFavoritesActions();
	const isFavorited = useIsProductFavorited(productId);

	if (!isSignedIn) return null;

	const handleFavoriteClick = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		void toggleFavorite(productId);
	};

	return (
		<Button
			type="button"
			variant="outline"
			size="icon-sm"
			onClick={handleFavoriteClick}
			aria-label={
				isFavorited ? m.product_card_remove_fav() : m.product_card_add_fav()
			}
			className="absolute top-2.5 right-2.5 z-10 rounded-full bg-card/90 backdrop-blur-xs border-border/80 shadow-sm hover:bg-card hover:scale-105 transition-transform"
		>
			<Heart
				className={cn(
					"size-4 transition-colors",
					isFavorited
						? "fill-rose-500 text-rose-500"
						: "text-muted-foreground hover:text-primary",
				)}
				aria-hidden="true"
			/>
		</Button>
	);
}

export function ProductCard({
	product,
	imagePriority = "lazy",
}: ProductCardProps) {
	const hasExcludedIngredient = useHasExcludedIngredient(product.ingredientIds);

	const storesList: StoreInfo[] =
		product.stores && product.stores.length > 0
			? product.stores
			: product.storeName
				? [{ name: product.storeName, logoUrl: null }]
				: [];

	const hasMultipleStores = storesList.length > 1;

	return (
		<Link
			to="/app/products/$productId"
			params={{ productId: product.id }}
			className="block h-full group focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl"
		>
			<Card
				asChild
				className="h-full py-0 gap-0 rounded-2xl bg-card border-border shadow-card hover:shadow-card-hover hover:border-ring/40 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden"
			>
				<article>
					{/* Product Photo Frame */}
					<div className="relative aspect-square w-full bg-secondary flex items-center justify-center overflow-hidden border-b border-border/70">
						{/* Top-Left Semantic Tier Badge */}
						<div className="absolute top-2.5 left-2.5 z-10">
							<ScoreBadge
								score={product.score}
								size="sm"
								className="drop-shadow-sm"
							/>
						</div>

						{/* Top-Right Favorite Button */}
						<ProductFavoriteButton productId={product.id} />

						{product.imageFrontUrl ? (
							<ProductImage
								src={product.imageFrontUrl}
								thumbhash={product.imageFrontThumbhash}
								alt={product.name}
								variant="thumb"
								responsive
								sizes="(max-width: 640px) 46vw, (max-width: 1280px) 30vw, 240px"
								width={480}
								height={480}
								fit="cover"
								priority={imagePriority === "high" ? "high" : "normal"}
								loading={imagePriority === "lazy" ? "lazy" : "eager"}
								className="w-full h-full group-hover:scale-105 transition-transform duration-500 motion-reduce:transition-none"
								fallback={
									<div className="text-muted-foreground flex flex-col items-center gap-1.5">
										<Package className="w-8 h-8 opacity-60" strokeWidth={1.5} />
										<span className="text-xs font-medium">
											{m.common_no_image()}
										</span>
									</div>
								}
							/>
						) : (
							<div className="text-muted-foreground flex flex-col items-center gap-1.5">
								<Package className="w-8 h-8 opacity-60" strokeWidth={1.5} />
								<span className="text-xs font-medium">
									{m.common_no_image()}
								</span>
							</div>
						)}
					</div>

					{/* Card Body */}
					<div className="p-3.5 pt-3 flex-1 flex flex-col gap-2">
						<h3 className="text-[15px] font-bold text-foreground line-clamp-2 leading-snug group-hover:text-primary transition-colors">
							{product.name}
						</h3>

						<div className="mt-auto flex flex-col gap-1.5 pt-0.5">
							{/* Excluded Ingredient Warning (placed right above store chips for instant shelf scanning) */}
							{hasExcludedIngredient && (
								<div className="flex items-center">
									<Badge
										variant="outline"
										className="bg-danger text-danger-foreground rounded-md text-[11px] font-semibold border-danger-border max-w-full"
									>
										<AlertTriangle
											className="size-3 shrink-0"
											aria-hidden="true"
										/>
										<span className="truncate">
											{m.product_card_excluded_warning()}
										</span>
									</Badge>
								</div>
							)}

							{/* Single Store Display */}
							{storesList.length === 1 && (
								<div className="flex items-center">
									<StoreChip store={storesList[0]} className="max-w-full" />
								</div>
							)}

							{/* Multiple Stores Display with Interactive Popover */}
							{hasMultipleStores && <MultiStoreBadge storesList={storesList} />}
						</div>
					</div>
				</article>
			</Card>
		</Link>
	);
}
