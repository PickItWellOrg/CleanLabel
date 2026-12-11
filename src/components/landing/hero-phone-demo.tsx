import {
	ArrowLeft,
	Calendar,
	ChevronRight,
	Flag,
	Heart,
	Home,
	Pause,
	Play,
	Plus,
	Search,
	ShieldAlert,
	SlidersHorizontal,
	Store,
	User,
	ZoomIn,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "#/components/brand-logo";
import { CategoryIcon } from "#/components/categories/category-icon";
import {
	getHeroDemoData,
	type HeroDemoProduct,
} from "#/components/landing/landing-data";
import { Button } from "#/components/ui/button";
import { ScoreBadge } from "#/components/ui/score-badge";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

type DemoPhase =
	| "home-browse"
	| "home-tap"
	| "product-top"
	| "product-details"
	| "outro";

type DemoState = {
	phase: DemoPhase;
	chapterRunKey: number;
	chapterDurationMs: number;
};

const PHASE_DURATIONS_MS: Record<DemoPhase, number> = {
	"home-browse": 2300,
	"home-tap": 1000,
	"product-top": 3200,
	"product-details": 3500,
	outro: 4300,
};

const NEXT_PHASE: Record<DemoPhase, DemoPhase> = {
	"home-browse": "home-tap",
	"home-tap": "product-top",
	"product-top": "product-details",
	"product-details": "outro",
	outro: "home-browse",
};

const CHAPTER_HOME_TOTAL_MS =
	PHASE_DURATIONS_MS["home-browse"] + PHASE_DURATIONS_MS["home-tap"];

function getChapterIndex(phase: DemoPhase): 0 | 1 | 2 | 3 {
	if (phase === "product-top") return 1;
	if (phase === "product-details") return 2;
	if (phase === "outro") return 3;
	return 0;
}

function getNextDemoState(prev: DemoState): DemoState {
	const nextPhase = NEXT_PHASE[prev.phase];
	const prevChapter = getChapterIndex(prev.phase);
	const nextChapter = getChapterIndex(nextPhase);

	if (prevChapter === nextChapter) {
		return {
			...prev,
			phase: nextPhase,
		};
	}

	const nextDuration =
		nextChapter === 0 ? CHAPTER_HOME_TOTAL_MS : PHASE_DURATIONS_MS[nextPhase];

	return {
		phase: nextPhase,
		chapterRunKey: prev.chapterRunKey + 1,
		chapterDurationMs: nextDuration,
	};
}

function ProductArtwork({
	product,
	iconClassName,
	imgClassName,
	fetchPriority,
}: {
	product: HeroDemoProduct;
	iconClassName?: string;
	imgClassName?: string;
	fetchPriority?: "high" | "low" | "auto";
}) {
	if (product.imageUrl) {
		return (
			<img
				src={product.imageUrl}
				alt=""
				width={320}
				height={428}
				loading="eager"
				decoding="async"
				fetchPriority={fetchPriority}
				draggable={false}
				className={cn(
					"w-full h-full object-cover object-center select-none",
					imgClassName,
				)}
			/>
		);
	}

	return (
		<CategoryIcon
			iconKey={product.categoryIconKey}
			loading="eager"
			className={iconClassName}
		/>
	);
}

/**
 * Interactive, looping miniature PickItWell app walkthrough inside a phone bezel
 * for the landing page hero. Adapts automatically to Locale and Light/Dark theme.
 */
export function HeroPhoneDemo() {
	const { featuredProduct, secondaryProducts, quickCategories } =
		getHeroDemoData();
	const homeProducts = [featuredProduct, ...secondaryProducts];

	const [demoState, setDemoState] = useState<DemoState>({
		phase: "home-browse",
		chapterRunKey: 0,
		chapterDurationMs: CHAPTER_HOME_TOTAL_MS,
	});
	const [isManuallyPaused, setIsManuallyPaused] = useState(false);
	const [isInView, setIsInView] = useState(true);
	const [isDocumentHidden, setIsDocumentHidden] = useState(false);
	const [scrollDistance, setScrollDistance] = useState(320);

	const containerRef = useRef<HTMLElement>(null);
	const detailViewportRef = useRef<HTMLDivElement>(null);
	const detailTrackRef = useRef<HTMLDivElement>(null);

	const remainingMsRef = useRef<number>(PHASE_DURATIONS_MS["home-browse"]);
	const phaseStartedAtRef = useRef<number | null>(null);
	const prevRunTokenRef = useRef<string>("home-browse:0");

	const isPaused = isManuallyPaused || !isInView || isDocumentHidden;

	const activeChapter = getChapterIndex(demoState.phase);
	const isProductView =
		demoState.phase === "product-top" || demoState.phase === "product-details";
	const isOutroView = demoState.phase === "outro";
	const isDarkTopBar = !isProductView;

	// Sync prefers-reduced-motion preference on client mount and changes
	useEffect(() => {
		const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
		const applyPreference = (matches: boolean) => {
			if (matches) {
				setIsManuallyPaused(true);
				setDemoState((prev) => ({
					phase: "product-top",
					chapterRunKey: prev.chapterRunKey + 1,
					chapterDurationMs: PHASE_DURATIONS_MS["product-top"],
				}));
			}
		};

		applyPreference(mediaQuery.matches);
		const onChange = (event: MediaQueryListEvent) => {
			applyPreference(event.matches);
		};
		mediaQuery.addEventListener("change", onChange);
		return () => mediaQuery.removeEventListener("change", onChange);
	}, []);

	// Pause when scrolled off-screen or browser tab becomes hidden
	useEffect(() => {
		const handleVisibility = () => {
			setIsDocumentHidden(document.visibilityState === "hidden");
		};
		handleVisibility();
		document.addEventListener("visibilitychange", handleVisibility);

		const el = containerRef.current;
		let observer: IntersectionObserver | undefined;
		if (el && typeof IntersectionObserver !== "undefined") {
			observer = new IntersectionObserver(
				(entries) => {
					const entry = entries[0];
					if (entry) {
						setIsInView(entry.isIntersecting);
					}
				},
				{ threshold: 0.2 },
			);
			observer.observe(el);
		}

		return () => {
			document.removeEventListener("visibilitychange", handleVisibility);
			observer?.disconnect();
		};
	}, []);

	// Measure exact scrollable distance inside the product detail viewport
	useEffect(() => {
		const viewport = detailViewportRef.current;
		const track = detailTrackRef.current;
		if (!viewport || !track) return;

		const measure = () => {
			setScrollDistance(
				Math.max(0, track.scrollHeight - viewport.clientHeight),
			);
		};

		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(viewport);
		observer.observe(track);
		return () => observer.disconnect();
	}, []);

	// Single phase timer with pause/resume preservation
	useEffect(() => {
		const runToken = `${demoState.phase}:${demoState.chapterRunKey}`;
		if (prevRunTokenRef.current !== runToken) {
			prevRunTokenRef.current = runToken;
			remainingMsRef.current = PHASE_DURATIONS_MS[demoState.phase];
		}

		if (isPaused) {
			phaseStartedAtRef.current = null;
			return;
		}

		phaseStartedAtRef.current = Date.now();
		const timeoutId = window.setTimeout(() => {
			phaseStartedAtRef.current = null;
			setDemoState((prev) => getNextDemoState(prev));
		}, remainingMsRef.current);

		return () => {
			window.clearTimeout(timeoutId);
			if (phaseStartedAtRef.current !== null) {
				const elapsed = Date.now() - phaseStartedAtRef.current;
				remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
				phaseStartedAtRef.current = null;
			}
		};
	}, [demoState.phase, demoState.chapterRunKey, isPaused]);

	const handleSelectChapter = (chapterIndex: 0 | 1 | 2) => {
		const targetPhase: DemoPhase =
			chapterIndex === 0
				? "home-browse"
				: chapterIndex === 1
					? "product-top"
					: "product-details";

		const durationMs =
			chapterIndex === 0
				? CHAPTER_HOME_TOTAL_MS
				: PHASE_DURATIONS_MS[targetPhase];

		setDemoState((prev) => ({
			phase: targetPhase,
			chapterRunKey: prev.chapterRunKey + 1,
			chapterDurationMs: durationMs,
		}));
	};

	const handleTogglePlayPause = () => {
		setIsManuallyPaused((prev) => !prev);
	};

	const chapters = [
		{ index: 0 as const, label: m.landing_hero_demo_step_home() },
		{ index: 1 as const, label: m.landing_hero_demo_step_product() },
		{ index: 2 as const, label: m.landing_hero_demo_step_stores() },
	];

	const navItems = [
		{ id: "home", label: m.nav_home(), Icon: Home, active: !isProductView },
		{ id: "search", label: m.nav_search(), Icon: Search, active: false },
		{ id: "favs", label: m.nav_favorites(), Icon: Heart, active: false },
		{ id: "stores", label: m.nav_stores(), Icon: Store, active: false },
		{ id: "profile", label: m.nav_profile(), Icon: User, active: false },
	];

	return (
		<figure
			ref={containerRef}
			className="mx-auto w-full max-w-[336px] sm:max-w-[364px] flex flex-col items-center"
		>
			<figcaption className="sr-only">
				{m.landing_hero_demo_figcaption()}
			</figcaption>

			{/* Phone Hardware Bezel */}
			<div className="relative w-full rounded-[2.6rem] bg-neutral-950 p-2.5 shadow-2xl border border-brand-forest-foreground/22">
				{/* Decorative App Screen (excluded from AT & tab order; described by figcaption) */}
				<div
					aria-hidden="true"
					className="relative h-[510px] sm:h-[548px] rounded-[2rem] bg-background text-foreground overflow-hidden flex flex-col select-none"
				>
					{/* Top Phone Status Bar + Dynamic Island */}
					<div
						className={cn(
							"relative z-30 h-9 px-5 flex items-center justify-between shrink-0 transition-colors duration-300",
							isDarkTopBar
								? "bg-brand-forest text-brand-forest-foreground"
								: "bg-sidebar text-foreground",
						)}
					>
						<span className="text-[11px] font-bold tracking-tight">9:41</span>
						<div className="w-20 h-4.5 rounded-full bg-neutral-950 shadow-inner" />
						<div className="flex items-center gap-1.5">
							<div className="flex items-end gap-0.5 h-2.5">
								<span className="w-0.5 h-1 rounded-full bg-current opacity-85" />
								<span className="w-0.5 h-1.5 rounded-full bg-current opacity-85" />
								<span className="w-0.5 h-2 rounded-full bg-current opacity-85" />
								<span className="w-0.5 h-2.5 rounded-full bg-current opacity-85" />
							</div>
							<div className="w-4.5 h-2.5 rounded-[3px] border border-current/70 p-[1.5px] flex items-center">
								<div className="w-full h-full rounded-[1px] bg-current" />
							</div>
						</div>
					</div>

					{/* Screen Viewport Stack */}
					<div className="relative flex-1 min-h-0 overflow-hidden">
						{/* Scenes 1-3: App Chrome (Home / Product Detail + Bottom Nav) */}
						<div className="absolute inset-0 flex flex-col">
							<div className="relative flex-1 min-h-0 overflow-hidden">
								{/* Scene 1: Miniature Home Browse & Tap */}
								<div
									className={cn(
										"absolute inset-0 flex flex-col bg-background hero-demo-screen-transition",
										isProductView
											? "-translate-x-8 opacity-0 pointer-events-none"
											: "translate-x-0 opacity-100",
									)}
								>
									{/* Botanical Home Hero Header */}
									<div className="relative bg-brand-forest text-brand-forest-foreground px-4 pt-1 pb-3.5 rounded-b-3xl shadow-sm shrink-0">
										<div className="pointer-events-none absolute inset-0 bg-hero-glow rounded-b-3xl" />
										<div className="relative z-10 mb-1 flex items-center">
											<BrandLogo surface="dark" size="xs" className="h-5" />
										</div>
										<p className="relative z-10 text-xl font-extrabold tracking-tight leading-tight text-brand-forest-foreground">
											{m.home_hero_title_line1()} {m.home_hero_title_line2()}
										</p>
										{/* Mock Integrated Search Bar */}
										<div className="relative z-10 mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-card border border-border px-3 py-2 shadow-xs">
											<div className="flex items-center gap-2 min-w-0">
												<Search className="w-3.5 h-3.5 text-brand-link shrink-0" />
												<span className="text-[11px] font-medium text-muted-foreground truncate">
													{m.home_search_placeholder()}
												</span>
											</div>
											<SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
										</div>
									</div>

									{/* Home Feed Body */}
									<div className="flex-1 min-h-0 px-3.5 py-2.5 space-y-2.5 overflow-hidden">
										{/* Quick Categories Strip */}
										<div className="space-y-1.5">
											<div className="flex items-baseline justify-between gap-2">
												<p className="text-[11px] font-bold tracking-tight text-foreground">
													{m.home_categories_heading()}
												</p>
												<span className="text-[10px] font-semibold text-brand-link shrink-0">
													{m.common_see_all()}
												</span>
											</div>
											<div className="grid grid-cols-4 gap-2">
												{quickCategories.map((category) => (
													<div
														key={category.iconKey}
														className="flex flex-col items-center gap-1 text-center"
													>
														<CategoryIcon
															iconKey={category.iconKey}
															loading="eager"
															className="w-10 h-10 sm:w-11 sm:h-11 drop-shadow-sm"
														/>
														<span className="text-[9px] font-semibold text-foreground line-clamp-1 leading-tight">
															{category.label}
														</span>
													</div>
												))}
											</div>
										</div>

										{/* Recently Added 3-Column Mini ProductCards */}
										<div className="space-y-1.5">
											<div className="flex items-baseline justify-between gap-2">
												<p className="text-[11px] font-bold tracking-tight text-foreground">
													{m.home_recent_heading()}
												</p>
												<span className="text-[10px] font-semibold text-brand-link shrink-0">
													{m.common_see_all()}
												</span>
											</div>

											<div className="grid grid-cols-3 gap-1.5">
												{homeProducts.map((item) => {
													const isFeatured = item.id === featuredProduct.id;
													const isTapped =
														isFeatured && demoState.phase === "home-tap";

													return (
														<div
															key={item.id}
															className={cn(
																"relative rounded-xl bg-card border shadow-card overflow-hidden flex flex-col transition-transform duration-200",
																isTapped
																	? "scale-[0.96] border-brand-gold ring-2 ring-brand-gold/45"
																	: "border-border",
															)}
														>
															{/* Translucent Touch Ripple on Tap */}
															{isTapped && (
																<span
																	data-paused={isPaused ? "true" : "false"}
																	className="hero-demo-tap-ripple absolute left-1/2 top-1/2 -ml-8 -mt-8 w-16 h-16 rounded-full bg-brand-gold/35 z-20"
																/>
															)}

															{/* Product Photo Frame */}
															<div className="relative aspect-square w-full bg-secondary overflow-hidden border-b border-border/80 flex items-center justify-center">
																<ProductArtwork
																	product={item}
																	iconClassName="w-8 h-8"
																	fetchPriority={
																		item.id === featuredProduct.id
																			? "high"
																			: undefined
																	}
																/>
																<div className="absolute top-1 left-1 z-10">
																	<ScoreBadge
																		score={item.score}
																		size="sm"
																		className="h-3.5 drop-shadow-sm"
																	/>
																</div>
																<span className="absolute top-1 right-1 z-10 w-4.5 h-4.5 rounded-full bg-card/90 border border-border/80 flex items-center justify-center shadow-2xs">
																	<Heart
																		className={cn(
																			"w-2.5 h-2.5",
																			item.isFavorited
																				? "fill-rose-500 text-rose-500"
																				: "text-muted-foreground",
																		)}
																	/>
																</span>
															</div>

															{/* Card Body */}
															<div className="p-1.5 flex-1 flex flex-col gap-1">
																<p className="text-[10px] font-bold text-foreground leading-tight line-clamp-2">
																	{item.name}
																</p>
																<div className="mt-auto flex items-center gap-0.5 min-w-0">
																	<span className="inline-flex items-center gap-0.5 rounded-full bg-secondary border border-border px-1 py-0.5 text-[8px] font-semibold text-foreground/85 min-w-0">
																		<Store className="w-2 h-2 shrink-0 text-muted-foreground" />
																		<span className="truncate">
																			{item.stores[0]}
																		</span>
																	</span>
																	{item.stores.length > 2 && (
																		<span className="inline-flex items-center rounded-full bg-accent border border-primary/20 px-1 py-0.5 text-[8px] font-bold text-accent-foreground shrink-0">
																			+{item.stores.length - 1}
																		</span>
																	)}
																</div>
															</div>
														</div>
													);
												})}
											</div>
										</div>
									</div>
								</div>

								{/* Scenes 2-3: Product Detail View + Guided Scroll */}
								<div
									className={cn(
										"absolute inset-0 flex flex-col bg-background hero-demo-screen-transition",
										isProductView
											? "translate-x-0 opacity-100"
											: "translate-x-full opacity-0 pointer-events-none",
									)}
								>
									{/* Sticky Sub-Header matching $productId.tsx */}
									<div className="shrink-0 h-11 px-3 bg-sidebar/95 border-b border-border flex items-center justify-between gap-2 z-10">
										<div className="flex items-center gap-1.5 min-w-0">
											<span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-card border border-border text-[10px] font-semibold text-foreground shrink-0">
												<ArrowLeft className="w-2.5 h-2.5" />
												<span>{m.common_back()}</span>
											</span>
											<span className="text-[11px] font-semibold text-muted-foreground truncate">
												{featuredProduct.name}
											</span>
										</div>

										<div className="flex items-center gap-1.5 shrink-0">
											<ScoreBadge
												score={featuredProduct.score}
												size="sm"
												className="h-4.5"
											/>
											<span
												className={cn(
													"inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-semibold",
													featuredProduct.isFavorited
														? "bg-danger border-danger-border"
														: "bg-card border-border",
												)}
											>
												<Heart
													className={cn(
														"w-2.5 h-2.5",
														featuredProduct.isFavorited
															? "fill-rose-500 text-rose-500"
															: "text-muted-foreground",
													)}
												/>
											</span>
										</div>
									</div>

									{/* Scrollable Product Content Viewport */}
									<div
										ref={detailViewportRef}
										className="relative flex-1 min-h-0 overflow-hidden"
									>
										<div
											ref={detailTrackRef}
											style={{
												transform:
													demoState.phase === "product-details"
														? `translate3d(0, -${scrollDistance}px, 0)`
														: "translate3d(0, 0, 0)",
											}}
											className="hero-demo-scroll-track p-3 space-y-2.5"
										>
											{/* Overview Hero Card matching $productId.tsx */}
											<div className="rounded-2xl bg-card border border-border p-3 space-y-3 shadow-card">
												{/* Large Product Photo Trigger Frame */}
												<div>
													<div className="relative h-40 sm:h-44 w-full rounded-xl bg-secondary border border-border overflow-hidden flex items-center justify-center">
														<span className="absolute top-2 left-2 z-10 rounded-full bg-card/90 border border-border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-foreground shadow-2xs">
															{m.product_photo_front_badge()}
														</span>
														<ProductArtwork
															product={featuredProduct}
															iconClassName="w-16 h-16"
														/>
														<span className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-card/90 border border-border text-accent-foreground flex items-center justify-center shadow-xs">
															<ZoomIn className="w-3 h-3" />
														</span>
													</div>
													<p className="mt-1.5 flex items-center justify-center gap-1 text-[10px] font-medium text-muted-foreground">
														<ZoomIn className="w-3 h-3 text-brand-link shrink-0" />
														<span>{m.product_tap_to_zoom()}</span>
													</p>
												</div>

												{/* Gold Score Spotlight */}
												<div className="rounded-xl bg-gradient-to-br from-amber-50 via-amber-100/70 to-brand-cream dark:from-amber-950/50 dark:via-amber-950/30 dark:to-card border border-amber-500/40 dark:border-amber-700/50 p-2.5 space-y-2">
													<div className="flex items-center gap-1.5 flex-wrap">
														<ScoreBadge
															score={featuredProduct.score}
															size="sm"
															className="h-4.5"
														/>
														<p className="text-[11px] font-extrabold text-amber-900 dark:text-amber-200 leading-tight">
															{m.product_tier_gold_title()}
														</p>
													</div>
													<p className="text-[10px] text-foreground/80 leading-snug">
														{m.product_tier_gold_desc()}
													</p>
													<span className="inline-flex items-center gap-1 rounded-full bg-card/90 border border-border px-2 py-0.5 text-[9px] font-bold text-foreground">
														<ShieldAlert className="w-2.5 h-2.5 text-brand-link shrink-0" />
														<span>{featuredProduct.additivesLabel}</span>
													</span>
												</div>

												{/* Brand, Title & Category Pill */}
												<div className="space-y-1">
													<p className="text-[10px] font-bold uppercase tracking-wider text-brand-link">
														{featuredProduct.brand}
													</p>
													<p className="text-base font-extrabold tracking-tight leading-tight text-foreground">
														{featuredProduct.name}
													</p>
													{featuredProduct.categoryLabel && (
														<div className="pt-1">
															<span className="inline-flex items-center gap-1.5 rounded-full bg-secondary border border-border pl-1 pr-2.5 py-0.5 text-[10px] font-semibold text-foreground max-w-full">
																<CategoryIcon
																	iconKey={featuredProduct.categoryIconKey}
																	loading="eager"
																	className="w-4 h-4 shrink-0"
																/>
																<span className="truncate">
																	{featuredProduct.categoryLabel}
																</span>
															</span>
														</div>
													)}
												</div>

												{/* Metadata Grid (Updated Date & Submitted By) */}
												<div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-border/70">
													<div className="rounded-xl bg-background border border-border px-2.5 py-2 flex items-start gap-1.5">
														<Calendar className="w-3 h-3 text-brand-link shrink-0 mt-0.5" />
														<div className="min-w-0">
															<p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground truncate">
																{m.product_last_updated()}
															</p>
															<p className="text-[10px] font-semibold text-foreground truncate">
																{featuredProduct.updatedAt}
															</p>
														</div>
													</div>
													<div className="rounded-xl bg-background border border-border px-2.5 py-2 flex items-start gap-1.5">
														<User className="w-3 h-3 text-brand-link shrink-0 mt-0.5" />
														<div className="min-w-0">
															<p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground truncate">
																{m.product_added_by()}
															</p>
															<p className="text-[10px] font-semibold text-foreground truncate">
																{featuredProduct.submittedBy}
															</p>
														</div>
													</div>
												</div>
											</div>

											{/* Declared Ingredients Card matching $productId.tsx */}
											<div className="rounded-2xl bg-card border border-border shadow-card overflow-hidden">
												<div className="p-3 border-b border-border/70 flex items-center justify-between gap-2">
													<div className="flex items-start gap-2 min-w-0">
														<span className="w-7 h-7 rounded-full bg-accent border border-primary/20 text-accent-foreground flex items-center justify-center shrink-0">
															<ShieldAlert className="w-3.5 h-3.5" />
														</span>
														<div className="min-w-0">
															<p className="text-xs font-bold tracking-tight text-foreground leading-snug">
																{m.product_declared_ingredients_title()}
															</p>
															<p className="text-[10px] text-muted-foreground leading-tight">
																{m.product_declared_ingredients_subtitle()}
															</p>
														</div>
													</div>
													<span className="inline-flex items-center rounded-full bg-accent border border-primary/20 text-accent-foreground px-2 py-0.5 text-[9px] font-semibold shrink-0">
														{featuredProduct.additivesLabel}
													</span>
												</div>

												<div className="p-3 space-y-2">
													<p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
														{m.product_label_ingredients()}
													</p>
													<div className="rounded-xl bg-background border border-border p-2.5 text-[11px] leading-relaxed text-foreground">
														{featuredProduct.ingredients}
													</div>
													<p className="text-[10px] text-muted-foreground">
														{m.product_no_additives_marked()}
													</p>
													<div className="pt-2 border-t border-border/70 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
														<span className="inline-flex items-center gap-1 text-muted-foreground font-medium">
															<Calendar className="w-3 h-3 shrink-0" />
															<span>
																{m.product_label_checked_on()}{" "}
																{featuredProduct.checkedDate}
															</span>
														</span>
														<span className="inline-flex items-center gap-1 font-bold text-brand-ochre">
															<Flag className="w-3 h-3 shrink-0" />
															<span>{m.product_report_error()}</span>
														</span>
													</div>
												</div>
											</div>

											{/* Available Stores Card matching $productId.tsx */}
											<div className="rounded-2xl bg-card border border-border shadow-card overflow-hidden">
												<div className="p-3 border-b border-border/70 flex items-center justify-between gap-2">
													<div className="flex items-start gap-2 min-w-0">
														<span className="w-7 h-7 rounded-full bg-accent border border-primary/20 text-accent-foreground flex items-center justify-center shrink-0">
															<Store className="w-3.5 h-3.5" />
														</span>
														<div className="min-w-0">
															<p className="text-xs font-bold tracking-tight text-foreground leading-snug">
																{m.product_available_at()}
															</p>
															<p className="text-[10px] text-muted-foreground leading-tight">
																{m.product_stores_spotted_subtitle()}
															</p>
														</div>
													</div>
													<span className="inline-flex items-center rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-[9px] font-semibold shrink-0">
														{m.common_stores_count({
															count: featuredProduct.stores.length,
														})}
													</span>
												</div>

												<div className="p-3 space-y-2">
													<ul className="space-y-1.5">
														{featuredProduct.stores.map((store) => (
															<li
																key={store}
																className="flex items-center justify-between gap-2 p-2 rounded-xl bg-background border border-border"
															>
																<div className="flex items-center gap-2 min-w-0">
																	<span className="w-5 h-5 rounded-full bg-accent text-accent-foreground flex items-center justify-center shrink-0">
																		<Store className="w-3 h-3" />
																	</span>
																	<span className="text-[11px] font-bold text-foreground truncate">
																		{store}
																	</span>
																</div>
																<ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
															</li>
														))}
													</ul>

													<div className="w-full px-2.5 py-2 rounded-xl border border-dashed border-ring/45 bg-accent/35 text-[10px] font-bold text-accent-foreground flex items-center justify-center gap-1 text-center">
														<Plus className="w-3 h-3 shrink-0" />
														<span>{m.product_report_another_store()}</span>
													</div>
												</div>
											</div>
										</div>
									</div>
								</div>
							</div>

							{/* Miniature 5-Tab Mobile Bottom Navigation */}
							<div className="shrink-0 bg-sidebar/95 border-t border-border px-2 py-1.5 grid grid-cols-5 items-center">
								{navItems.map(({ id, label, Icon, active }) => (
									<div
										key={id}
										className={cn(
											"flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg",
											active
												? "bg-accent text-accent-foreground font-semibold"
												: "text-muted-foreground",
										)}
									>
										<Icon
											className="w-3.5 h-3.5 shrink-0"
											strokeWidth={active ? 2.25 : 1.85}
										/>
										<span className="text-[9px] leading-none tracking-tight truncate max-w-full px-0.5">
											{label}
										</span>
									</div>
								))}
							</div>
						</div>

						{/* Scene 4: Staggered "So, PickItWell" Closing Slide */}
						<div
							className={cn(
								"absolute inset-0 z-20 bg-brand-forest text-brand-forest-foreground flex flex-col items-center justify-center px-6 text-center hero-demo-screen-transition",
								isOutroView
									? "opacity-100 scale-100"
									: "opacity-0 scale-105 pointer-events-none",
							)}
						>
							<div className="pointer-events-none absolute inset-0 bg-hero-glow" />
							<div
								key={
									isOutroView
										? `outro-${demoState.chapterRunKey}`
										: "outro-idle"
								}
								className="relative z-10 w-full flex flex-col items-center gap-4"
							>
								<p
									lang="en"
									data-paused={isPaused ? "true" : "false"}
									className="font-display text-3xl sm:text-[2rem] font-bold tracking-tight text-brand-forest-foreground hero-demo-outro-so"
								>
									{m.landing_hero_demo_outro_lead()}
								</p>
								<div
									data-paused={isPaused ? "true" : "false"}
									className="hero-demo-outro-logo flex justify-center w-full"
								>
									<BrandLogo
										surface="dark"
										size="md"
										className="h-24 sm:h-28 w-auto max-w-[82%]"
									/>
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* Accessible Screen Tap/Click Overlay (sibling outside aria-hidden & overflow-hidden) */}
				<button
					type="button"
					onClick={handleTogglePlayPause}
					aria-label={
						isManuallyPaused
							? m.landing_hero_demo_play()
							: m.landing_hero_demo_pause()
					}
					className="absolute inset-2.5 z-40 rounded-[2rem] cursor-pointer bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-forest-foreground"
				/>
			</div>

			{/* Minimal Chapter Progress & Play/Pause Controls */}
			<fieldset className="mt-4 w-full border-0 p-0 m-0 min-w-0">
				<legend className="sr-only">
					{m.landing_hero_demo_controls_aria()}
				</legend>
				<div className="w-full flex items-center gap-2 px-1">
					<div className="flex-1 grid grid-cols-3 gap-2">
						{chapters.map((chapter) => {
							const isActive = activeChapter === chapter.index;
							const isCompleted = activeChapter > chapter.index;

							return (
								<button
									key={chapter.index}
									type="button"
									onClick={() => handleSelectChapter(chapter.index)}
									aria-current={isActive ? "step" : undefined}
									className="group min-h-11 py-1.5 px-1 flex flex-col justify-center gap-1.5 text-left cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
								>
									<span
										className={cn(
											"block w-full h-1.5 rounded-full overflow-hidden transition-colors",
											isActive && isPaused
												? "bg-brand-forest-foreground/35"
												: "bg-brand-forest-foreground/22",
										)}
									>
										{isActive ? (
											<span
												key={demoState.chapterRunKey}
												data-paused={isPaused ? "true" : "false"}
												style={
													{
														"--demo-duration": `${demoState.chapterDurationMs}ms`,
													} as React.CSSProperties
												}
												className="hero-demo-progress-bar block w-full h-full rounded-full bg-brand-gold"
											/>
										) : (
											<span
												className={cn(
													"block w-full h-full rounded-full transition-colors",
													isCompleted ? "bg-brand-gold/80" : "bg-transparent",
												)}
											/>
										)}
									</span>
									<span
										className={cn(
											"text-[11px] font-semibold tracking-tight transition-colors",
											isActive
												? "text-brand-forest-foreground"
												: "text-brand-forest-foreground/65 group-hover:text-brand-forest-foreground/90",
										)}
									>
										{chapter.label}
									</span>
								</button>
							);
						})}
					</div>

					<Button
						type="button"
						variant="outline"
						size="icon"
						onClick={handleTogglePlayPause}
						aria-label={
							isManuallyPaused
								? m.landing_hero_demo_play()
								: m.landing_hero_demo_pause()
						}
						className={cn(
							"min-w-11 min-h-11 rounded-full shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground",
							isManuallyPaused
								? "bg-brand-gold hover:bg-brand-gold/90 border-brand-gold text-brand-gold-foreground hover:text-brand-gold-foreground shadow-xs"
								: "bg-brand-forest-foreground/10 hover:bg-brand-forest-foreground/18 border-brand-forest-foreground/25 text-brand-forest-foreground hover:text-brand-forest-foreground",
						)}
					>
						{isManuallyPaused ? (
							<Play
								className="size-4 fill-current translate-x-[1px]"
								aria-hidden="true"
							/>
						) : (
							<Pause className="size-4" aria-hidden="true" />
						)}
					</Button>
				</div>
			</fieldset>
		</figure>
	);
}
