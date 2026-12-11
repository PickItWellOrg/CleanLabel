import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { HeroPhoneDemo } from "#/components/landing/hero-phone-demo";
import { Button } from "#/components/ui/button";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

export function HeroSection({
	heroHeadingId,
	isSignedIn,
}: {
	heroHeadingId: string;
	isSignedIn: boolean;
}) {
	const primaryCtaTarget = isSignedIn
		? ("/app" as const)
		: ("/signup" as const);
	const primaryCtaLabel = isSignedIn
		? m.landing_header_cta_signed_in()
		: m.landing_hero_cta_signed_out();
	const { canInstall, isInstalling, triggerInstall } = usePwaInstall();

	return (
		<section
			aria-labelledby={heroHeadingId}
			className="bg-brand-forest text-brand-forest-foreground"
		>
			<div className="max-w-6xl mx-auto px-4 md:px-6 pt-10 pb-14 sm:pt-14 sm:pb-18 lg:py-20">
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12">
					{/* Left Column: Copy + CTAs */}
					<div className="lg:mt-20 lg:col-span-6 space-y-5">
						<p
							lang="en"
							className="font-display text-[2.5rem] sm:text-5xl lg:text-[3.65rem] font-bold tracking-tight leading-[1.04] text-brand-forest-foreground text-balance"
						>
							{m.landing_hero_slogan_line1()}
							<br />
							{m.landing_hero_slogan_line2()}
						</p>

						<h1
							id={heroHeadingId}
							tabIndex={-1}
							className="text-xl sm:text-2xl font-medium leading-snug text-white max-w-xl text-pretty outline-none"
						>
							{m.landing_hero_subtitle()}
						</h1>

						<p className="text-base sm:text-[17px] text-brand-forest-foreground/82 leading-relaxed max-w-lg text-pretty">
							{m.landing_hero_body()}
						</p>

						<div className="pt-2">
							<div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
								<Button
									asChild
									className="h-auto min-h-12 px-7 py-3.5 rounded-full bg-brand-gold hover:bg-brand-gold/90 text-brand-gold-foreground text-sm sm:text-base font-extrabold shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
								>
									<Link to={primaryCtaTarget}>{primaryCtaLabel}</Link>
								</Button>

								<div
									className="pwa-install-slot w-full sm:w-auto"
									data-visible={canInstall ? "true" : "false"}
									aria-hidden={!canInstall}
									inert={!canInstall || undefined}
								>
									<Button
										type="button"
										variant="outline"
										tabIndex={canInstall ? undefined : -1}
										aria-disabled={isInstalling || undefined}
										onClick={triggerInstall}
										className="w-full sm:w-auto h-auto min-h-12 px-6 py-3.5 rounded-full border-2 border-brand-gold bg-transparent hover:bg-brand-gold/14 hover:text-brand-forest-foreground text-brand-forest-foreground text-sm sm:text-base font-bold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
									>
										<Download className="w-4 h-4 shrink-0" aria-hidden="true" />
										<span>
											{isInstalling
												? m.pwa_install_installing()
												: m.pwa_install_button()}
										</span>
									</Button>
								</div>
							</div>
						</div>
					</div>

					{/* Right Column: Interactive Phone Walkthrough */}
					<div className="lg:col-span-6">
						<HeroPhoneDemo />
					</div>
				</div>
			</div>
		</section>
	);
}
