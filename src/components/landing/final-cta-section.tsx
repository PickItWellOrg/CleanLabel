import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { ClosingArtwork } from "#/components/landing/grocery-art";
import { Button } from "#/components/ui/button";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

export function FinalCtaSection({ isSignedIn }: { isSignedIn: boolean }) {
	const ctaTarget = isSignedIn ? ("/app" as const) : ("/signup" as const);
	const ctaLabel = isSignedIn
		? m.landing_header_cta_signed_in()
		: m.landing_final_cta_signed_out();
	const { canInstall, isInstalling, triggerInstall } = usePwaInstall();

	return (
		<section
			aria-labelledby="final-cta-heading"
			className="relative overflow-hidden bg-brand-forest text-brand-forest-foreground"
		>
			<div className="max-w-xl lg:w-[52%] mx-auto px-5 py-14 sm:py-20 flex flex-col items-center text-center gap-5">
				<ClosingArtwork />
				<h2
					id="final-cta-heading"
					className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-brand-forest-foreground text-balance"
				>
					{m.landing_final_title()}
				</h2>
				<p className="max-w-xl text-base sm:text-lg text-brand-forest-foreground/85 font-medium leading-relaxed text-pretty">
					{m.landing_final_subtitle()}
				</p>

				<div className="pt-1 flex flex-wrap items-center justify-center gap-3.5">
					<Button
						asChild
						className="h-auto min-h-12 px-7 py-3.5 rounded-full bg-brand-gold hover:bg-brand-gold/90 text-brand-gold-foreground text-sm sm:text-base font-extrabold shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
					>
						<Link to={ctaTarget}>{ctaLabel}</Link>
					</Button>

					{canInstall && (
						<Button
							type="button"
							variant="outline"
							aria-disabled={isInstalling || undefined}
							onClick={triggerInstall}
							className="h-auto min-h-12 px-6 py-3.5 rounded-full border-2 border-brand-gold bg-transparent hover:bg-brand-gold/14 hover:text-brand-forest-foreground text-brand-forest-foreground text-sm sm:text-base font-bold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
						>
							<Download className="w-4 h-4 shrink-0" aria-hidden="true" />
							<span>
								{isInstalling
									? m.pwa_install_installing()
									: m.pwa_install_button()}
							</span>
						</Button>
					)}
				</div>
			</div>
		</section>
	);
}
