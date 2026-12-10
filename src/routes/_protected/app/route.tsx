import {
	createFileRoute,
	Link,
	Outlet,
	useLocation,
	useRouteContext,
} from "@tanstack/react-router";
import { Heart, Home, Search, Store, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "#/components/brand-logo";
import { LanguageSwitcher } from "#/components/language-switcher";
import { NotFound } from "#/components/NotFound";
import { Onboarding } from "#/components/Onboarding";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/_protected/app")({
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

function RouteComponent() {
	const { session } = useRouteContext({ from: "/_protected" });
	const navItems = getNavItems();
	const isCompact = useCompactMobileNav();

	return (
		<div className="relative min-h-screen pb-(--mobile-nav-clearance) md:pb-10 bg-[#FAF8F5] dark:bg-[#0E1612] text-[#1B3328] dark:text-[#EDF2EE]">
			{/* Desktop & Tablet Slim Top Navigation */}
			<header className="hidden md:block sticky top-0 z-40 bg-[#1B4332]/95 dark:bg-[#112A1F]/95 backdrop-blur-md border-b border-[#FCE8C6]/12">
				<div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
					<Link
						to="/app"
						className="inline-flex items-center rounded-lg px-0.5 py-0.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8AB54]"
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
									className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8AB54]"
									inactiveProps={{
										className:
											"font-medium text-[#FCE8C6]/82 hover:text-[#FCE8C6] hover:bg-[#FBF4E6]/10",
									}}
									activeProps={{
										className:
											"bg-[#FBF4E6]/16 text-[#FCE8C6] font-semibold ring-1 ring-[#FCE8C6]/18 hover:bg-[#FBF4E6]/20",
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

			<Onboarding user={session.user} />
			<Outlet />

			{/* Mobile Floating Pill Navigation */}
			<div className="md:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pb-(--mobile-nav-bottom-offset)">
				<nav
					aria-label={m.nav_mobile_aria()}
					data-compact={isCompact ? "true" : "false"}
					className={cn(
						"relative pointer-events-auto max-w-md mx-auto grid grid-cols-5 items-center gap-0.5 p-1.5 min-h-(--mobile-nav-height) rounded-[28px] origin-bottom bg-[#FDFBF7]/92 supports-backdrop-filter:bg-[#FDFBF7]/58 dark:bg-[#131F19]/92 dark:supports-backdrop-filter:bg-[#131F19]/58 backdrop-blur-2xl backdrop-saturate-180 border border-white/65 dark:border-white/12 shadow-[0_8px_32px_rgba(27,67,50,0.14),0_1px_3px_rgba(27,67,50,0.08),inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.5),0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out has-focus-visible:scale-100 has-focus-visible:translate-y-0",
						isCompact
							? "motion-safe:scale-[0.88] motion-safe:translate-y-1"
							: "scale-100 translate-y-0",
					)}
				>
					{navItems.map(({ to, label, Icon, exact }) => (
						<Link
							key={to}
							to={to}
							activeOptions={{ exact }}
							className="flex flex-col items-center justify-center gap-1 min-h-13 min-w-11 px-0.5 rounded-[22px] text-[#3E4D44] dark:text-[#B8C7BD] hover:text-[#1B4332] dark:hover:text-[#CBE3D4] select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] transition-[color,background-color,transform] duration-150 motion-safe:active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332] dark:focus-visible:ring-[#6EC89A] forced-colors:border forced-colors:border-transparent"
							activeProps={{
								className:
									"bg-[#E3EDE7]/85 dark:bg-[#1E3A2C]/85 text-[#1B4332] dark:text-[#CBE3D4] font-semibold shadow-[inset_0_0_0_1px_rgba(27,67,50,0.08)] dark:shadow-[inset_0_0_0_1px_rgba(203,227,212,0.12)] forced-colors:border-[Highlight]",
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
