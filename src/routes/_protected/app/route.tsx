import {
	createFileRoute,
	Link,
	Outlet,
	useLocation,
	useRouteContext,
} from "@tanstack/react-router";
import { Heart, Home, Search, Store, User } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { UserProductPreferencesProvider } from "#/components/app/user-product-preferences";
import { BrandLogo } from "#/components/brand-logo";
import { LanguageSwitcher } from "#/components/language-switcher";
import { NotFound } from "#/components/NotFound";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import {
	userExcludedIngredientsQueryOptions,
	userFavoriteProductsQueryOptions,
} from "#/queries/profile-queries";

const Onboarding = lazy(() =>
	import("#/components/Onboarding").then((mod) => ({
		default: mod.Onboarding,
	})),
);

export const Route = createFileRoute("/_protected/app")({
	loader: ({ context: { queryClient, session } }) => {
		void queryClient
			.query({
				...userExcludedIngredientsQueryOptions(session.user.id),
				staleTime: "static",
			})
			.catch(() => {});
		void queryClient
			.query({
				...userFavoriteProductsQueryOptions(),
				staleTime: "static",
			})
			.catch(() => {});
	},
	notFoundComponent: () => <NotFound embedded />,
	component: RouteComponent,
});

function getNavItems() {
	return [
		{ to: "/app" as const, label: m.nav_home(), Icon: Home, exact: true },
		{
			to: "/app/search" as const,
			label: m.nav_search(),
			Icon: Search,
			exact: false,
		},
		{
			to: "/app/favorites" as const,
			label: m.nav_favorites(),
			Icon: Heart,
			exact: false,
		},
		{
			to: "/app/stores" as const,
			label: m.nav_stores(),
			Icon: Store,
			exact: false,
		},
		{
			to: "/app/profile" as const,
			label: m.nav_profile(),
			Icon: User,
			exact: false,
		},
	];
}

function useCompactMobileNav() {
	const pathname = useLocation({ select: (loc) => loc.pathname });
	const [isCompact, setIsCompact] = useState(false);
	const lastScrollYRef = useRef(0);
	const anchorScrollYRef = useRef(0);
	const lastDirectionRef = useRef<"up" | "down" | null>(null);

	useEffect(() => {
		void pathname;
		setIsCompact(false);
		if (typeof window !== "undefined") {
			const y = Math.max(0, window.scrollY);
			lastScrollYRef.current = y;
			anchorScrollYRef.current = y;
			lastDirectionRef.current = null;
		}
	}, [pathname]);

	useEffect(() => {
		if (typeof window === "undefined") {
			return;
		}

		let frameId = 0;

		const updateFromScroll = () => {
			frameId = 0;

			if (window.innerWidth >= 768) {
				setIsCompact(false);
				return;
			}

			const currentY = Math.max(0, window.scrollY);

			if (currentY <= 24) {
				setIsCompact(false);
				lastScrollYRef.current = currentY;
				anchorScrollYRef.current = currentY;
				lastDirectionRef.current = null;
				return;
			}

			const maxScrollY = Math.max(
				0,
				document.documentElement.scrollHeight - window.innerHeight,
			);
			if (maxScrollY > 0 && currentY >= maxScrollY - 8) {
				lastScrollYRef.current = currentY;
				return;
			}

			const step = currentY - lastScrollYRef.current;
			if (Math.abs(step) < 1) {
				return;
			}

			const dir = step > 0 ? "down" : "up";
			if (dir !== lastDirectionRef.current) {
				lastDirectionRef.current = dir;
				anchorScrollYRef.current = lastScrollYRef.current;
			}

			const travel = currentY - anchorScrollYRef.current;
			if (dir === "down" && travel >= 24 && currentY > 48) {
				setIsCompact(true);
			} else if (dir === "up" && travel <= -16) {
				setIsCompact(false);
			}

			lastScrollYRef.current = currentY;
		};

		const handleScroll = () => {
			if (frameId !== 0) {
				return;
			}
			frameId = window.requestAnimationFrame(updateFromScroll);
		};

		window.addEventListener("scroll", handleScroll, { passive: true });
		return () => {
			window.removeEventListener("scroll", handleScroll);
			if (frameId !== 0) {
				window.cancelAnimationFrame(frameId);
			}
		};
	}, []);

	return isCompact;
}

function MobileBottomNav({
	navItems,
}: {
	navItems: ReturnType<typeof getNavItems>;
}) {
	const isCompact = useCompactMobileNav();

	return (
		<div className="md:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pb-(--mobile-nav-bottom-offset)">
			<div
				className={cn(
					"max-w-md mx-auto origin-center motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out has-focus-visible:scale-100",
					isCompact ? "motion-safe:scale-[0.9]" : "scale-100",
				)}
			>
				<nav
					aria-label={m.nav_mobile_aria()}
					data-compact={isCompact ? "true" : "false"}
					className="relative pointer-events-auto touch-none grid grid-cols-5 items-center gap-0.5 p-1.5 min-h-(--mobile-nav-height) rounded-[28px] bg-sidebar/92 supports-backdrop-filter:bg-sidebar/58 backdrop-blur-2xl backdrop-saturate-180 border border-white/65 dark:border-white/12 shadow-hero ring-1 ring-inset ring-white/50 dark:ring-white/10 transform-gpu isolate"
				>
					{navItems.map(({ to, label, Icon, exact }) => (
						<Link
							key={to}
							to={to}
							viewTransition={false}
							activeOptions={{ exact }}
							className="flex flex-col items-center justify-center gap-1 min-h-13 min-w-11 px-0.5 rounded-[22px] text-foreground/80 hover:text-primary select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] transition-[color,background-color,scale] duration-150 motion-safe:active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring forced-colors:border forced-colors:border-transparent"
							activeProps={{
								className:
									"bg-accent/85 text-accent-foreground font-semibold ring-1 ring-inset ring-primary/10 forced-colors:border-[Highlight]",
							}}
						>
							{({ isActive }) => (
								<>
									<Icon
										className="w-5 h-5 shrink-0"
										strokeWidth={isActive ? 2.25 : 1.8}
										aria-hidden="true"
									/>
									<span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
										{label}
									</span>
								</>
							)}
						</Link>
					))}
				</nav>
			</div>
		</div>
	);
}

function RouteComponent() {
	const { session } = useRouteContext({ from: "/_protected" });
	const navItems = getNavItems();

	return (
		<div className="relative min-h-screen pb-(--mobile-nav-clearance) md:pb-10 bg-background text-foreground">
			{/* Desktop & Tablet Slim Top Navigation */}
			<header className="hidden md:block sticky top-0 z-40 bg-brand-forest/95 backdrop-blur-md border-b border-brand-forest-foreground/12">
				<div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
					<Link
						to="/app"
						className="inline-flex items-center rounded-lg px-0.5 py-0.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
					>
						<BrandLogo surface="dark" size="lg" fetchPriority="high" />
					</Link>

					<div className="flex items-center gap-3">
						<nav
							aria-label={m.nav_primary_aria()}
							className="flex items-center gap-1.5"
						>
							{navItems.map(({ to, label, Icon, exact }) => (
								<Link
									key={to}
									to={to}
									activeOptions={{ exact }}
									className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
									inactiveProps={{
										className:
											"font-medium text-brand-forest-foreground/82 hover:text-brand-forest-foreground hover:bg-brand-forest-foreground/10",
									}}
									activeProps={{
										className:
											"bg-brand-forest-foreground/16 text-brand-forest-foreground font-semibold ring-1 ring-brand-forest-foreground/18 hover:bg-brand-forest-foreground/20",
									}}
								>
									<Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
									<span>{label}</span>
								</Link>
							))}
						</nav>

						<LanguageSwitcher surface="dark" isSignedIn />
					</div>
				</div>
			</header>

			<UserProductPreferencesProvider
				key={session.user.id}
				userId={session.user.id}
			>
				{!session.user.hasCompletedOnboarding && (
					<Suspense fallback={null}>
						<Onboarding user={session.user} />
					</Suspense>
				)}
				<Outlet />
			</UserProductPreferencesProvider>

			{/* Mobile Floating Pill Navigation */}
			<MobileBottomNav navItems={navItems} />
		</div>
	);
}
