import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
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
			className="max-w-6xl mx-auto px-4 md:px-6 pb-16 md:pb-24"
		>
			<div className="rounded-3xl md:rounded-[2.25rem] bg-[#1B4332] dark:bg-[#173729] text-[#FBF4E6] shadow-[0_16px_40px_rgba(27,67,50,0.18)] px-6 py-12 sm:px-10 sm:py-16 flex flex-col items-center text-center gap-5">
				<h2
					id="final-cta-heading"
					className="display-title text-3xl sm:text-4xl font-bold tracking-tight text-[#FCE8C6] text-balance"
				>
					{m.landing_final_title()}
				</h2>
				<p className="max-w-xl text-base sm:text-lg text-[#D9E3DC] font-medium leading-relaxed text-pretty">
					{m.landing_final_subtitle()}
				</p>

				<div className="pt-1 flex flex-wrap items-center justify-center gap-3.5">
					<Button
						asChild
						className="h-auto min-h-12 px-7 py-3.5 rounded-full bg-[#D8AB54] hover:bg-[#E2BA68] text-[#112A1F] text-sm sm:text-base font-extrabold shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FCE8C6]"
					>
						<Link to={ctaTarget}>{ctaLabel}</Link>
					</Button>

					{canInstall && (
						<Button
							type="button"
							variant="outline"
							aria-disabled={isInstalling || undefined}
							onClick={triggerInstall}
							className="h-auto min-h-12 px-6 py-3.5 rounded-full border-2 border-[#D8AB54] dark:border-[#D8AB54] bg-transparent dark:bg-transparent hover:bg-[#D8AB54]/14 dark:hover:bg-[#D8AB54]/14 hover:text-[#FCE8C6] text-[#FCE8C6] text-sm sm:text-base font-bold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FCE8C6]"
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
