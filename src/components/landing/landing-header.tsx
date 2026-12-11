import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useState } from "react";
import { BrandLogo } from "#/components/brand-logo";
import { getHeaderLinks } from "#/components/landing/landing-data";
import { LanguageSwitcher } from "#/components/language-switcher";
import { Button } from "#/components/ui/button";
import { Separator } from "#/components/ui/separator";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

export function LandingHeader({
	isSignedIn,
	isLandingPage = true,
}: {
	isSignedIn: boolean;
	isLandingPage?: boolean;
}) {
	const [mobileNavOpen, setMobileNavOpen] = useState(false);
	const { isStandalone } = usePwaInstall();
	const hideMarketingLinks = !isLandingPage && isStandalone;

	const headerLinks = getHeaderLinks();
	const ctaTarget = isSignedIn ? ("/app" as const) : ("/signup" as const);
	const ctaLabel = isSignedIn
		? m.landing_header_cta_signed_in()
		: m.landing_header_cta_signed_out();

	const brandClassName =
		"inline-flex items-center rounded-lg px-0.5 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold shrink-0";
	const brandContent = (
		<BrandLogo surface="dark" size="lg" fetchPriority="high" />
	);

	const desktopNavLinkClassName =
		"inline-flex items-center min-h-9 px-3.5 py-1.5 rounded-xl text-sm font-semibold text-brand-forest-foreground/82 hover:text-brand-forest-foreground hover:bg-brand-forest-foreground/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold";
	const mobileNavLinkClassName =
		"flex items-center min-h-11 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-brand-forest-foreground/85 hover:text-brand-forest-foreground hover:bg-brand-forest-foreground/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold";

	return (
		<header className="sticky top-0 z-40 bg-brand-forest/95 backdrop-blur-md border-b border-brand-forest-foreground/12">
			<div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
				{isLandingPage ? (
					<a href="#top" className={brandClassName}>
						{brandContent}
					</a>
				) : (
					<Link
						to={hideMarketingLinks ? "/app" : "/"}
						className={brandClassName}
					>
						{brandContent}
					</Link>
				)}

				<nav
					aria-label={m.landing_header_nav_aria()}
					className="flex items-center gap-2 md:gap-4"
				>
					{!hideMarketingLinks && (
						<ul className="hidden md:flex items-center gap-1">
							{headerLinks.map((item) => (
								<li key={item.href}>
									{isLandingPage ? (
										<a href={item.href} className={desktopNavLinkClassName}>
											{item.label}
										</a>
									) : (
										<Link
											to="/"
											hash={item.hash}
											className={desktopNavLinkClassName}
										>
											{item.label}
										</Link>
									)}
								</li>
							))}
						</ul>
					)}

					<LanguageSwitcher
						surface="dark"
						isSignedIn={isSignedIn}
						className="hidden md:inline-flex"
					/>

					<Button
						asChild
						className="h-auto min-h-10 px-4 sm:px-5 py-2 rounded-full bg-brand-gold hover:bg-brand-gold/90 text-brand-gold-foreground text-xs sm:text-sm font-extrabold shadow-xs shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
					>
						<Link to={ctaTarget}>{ctaLabel}</Link>
					</Button>

					<Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
						<SheetTrigger asChild>
							<Button
								type="button"
								variant="outline"
								size="icon"
								aria-label={m.landing_header_open_menu()}
								className="md:hidden w-11 h-11 rounded-xl border-brand-forest-foreground/22 bg-brand-forest-foreground/8 text-brand-forest-foreground hover:bg-brand-forest-foreground/15 hover:text-brand-forest-foreground touch-manipulation"
							>
								<Menu className="w-5 h-5" aria-hidden="true" />
							</Button>
						</SheetTrigger>
						<SheetContent
							side="right"
							className="bg-brand-forest text-brand-forest-foreground border-brand-forest-foreground/15 p-0 gap-0"
						>
							<SheetHeader className="p-5 pb-4 border-b border-brand-forest-foreground/12 text-left">
								<SheetTitle className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-brand-forest-foreground">
									<BrandLogo surface="dark" size="sm" />
									<span className="sr-only">PickItWell</span>
								</SheetTitle>
								<SheetDescription className="sr-only">
									{m.landing_header_menu_description()}
								</SheetDescription>
							</SheetHeader>

							<nav
								aria-label={m.landing_header_mobile_nav_aria()}
								className="flex flex-col p-4 gap-1"
							>
								{!hideMarketingLinks && (
									<>
										{headerLinks.map((item) =>
											isLandingPage ? (
												<a
													key={item.href}
													href={item.href}
													onClick={() => setMobileNavOpen(false)}
													className={mobileNavLinkClassName}
												>
													{item.label}
												</a>
											) : (
												<Link
													key={item.href}
													to="/"
													hash={item.hash}
													onClick={() => setMobileNavOpen(false)}
													className={mobileNavLinkClassName}
												>
													{item.label}
												</Link>
											),
										)}

										<Separator className="my-3 bg-brand-forest-foreground/14" />
									</>
								)}

								<div className="flex items-center justify-between px-3.5 py-2">
									<span className="text-xs font-semibold text-brand-forest-foreground/80">
										{m.nav_language_switcher_label()}
									</span>
									<LanguageSwitcher
										surface="dark"
										isSignedIn={isSignedIn}
										showNativeLabel
									/>
								</div>

								<Separator className="my-3 bg-brand-forest-foreground/14" />

								<Button
									asChild
									className="w-full h-auto min-h-11 px-5 py-2.5 rounded-full bg-brand-gold hover:bg-brand-gold/90 text-brand-gold-foreground text-sm font-extrabold shadow-xs"
								>
									<Link to={ctaTarget} onClick={() => setMobileNavOpen(false)}>
										{ctaLabel}
									</Link>
								</Button>
							</nav>
						</SheetContent>
					</Sheet>
				</nav>
			</div>
		</header>
	);
}
