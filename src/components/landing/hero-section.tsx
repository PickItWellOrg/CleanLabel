import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { LabelIllustration } from "#/components/landing/label-illustration";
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
			className="label-hero bg-brand-forest text-brand-forest-foreground"
		>
			<div className="label-stage max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-9 lg:py-14">
				<div className="grid items-center lg:grid-cols-[46fr_54fr] gap-3 sm:gap-6 lg:gap-0">
					{/* Left Column: Copy + CTAs */}
					<div className="mx-auto lg:mx-0 max-w-xl space-y-5 lg:space-y-7">
						<p
							lang="en"
							className="font-display text-[clamp(2.55rem,12.5vw,5.25rem)] lg:text-[clamp(4rem,6.45vw,5.25rem)] font-semibold tracking-[-0.035em] [word-spacing:0.095em] [font-optical-sizing:none] leading-[1.02]"
						>
							{m.landing_hero_slogan_line1()}
							<br />
							<span className="text-brand-gold">
								{m.landing_hero_slogan_line2()}
							</span>
						</p>

						<h1
							id={heroHeadingId}
							tabIndex={-1}
							className="text-lg sm:text-2xl font-semibold leading-snug max-w-lg text-pretty outline-none"
						>
							{m.landing_hero_subtitle()}
						</h1>

						<p className="text-base sm:text-[17px] text-brand-forest-foreground/82 leading-relaxed max-w-lg text-pretty">
							{m.landing_hero_body()}
						</p>

						<div className="pt-1">
							<div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
								<Button
									asChild
									className="h-auto min-h-12 px-7 py-3.5 rounded-full bg-brand-gold hover:bg-brand-gold/90 text-brand-gold-foreground text-sm sm:text-base font-extrabold shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
								>
									<Link to={primaryCtaTarget}>{primaryCtaLabel}</Link>
								</Button>

								<div
									className="pwa-install-slot max-sm:data-[visible=false]:hidden w-full sm:w-auto"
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

					<LabelIllustration />
				</div>
			</div>
		</section>
	);
}
