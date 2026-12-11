import { Download } from "lucide-react";
import { INSTAGRAM_URL } from "#/components/landing/landing-data";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import { InstagramIcon } from "#/components/ui/social-icons";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

export function FounderStorySection() {
	const { canInstall, isInstalling, triggerInstall } = usePwaInstall();

	const actionCards = [
		{
			id: "install",
			title: m.landing_organic_card1_title(),
			description: m.landing_organic_card1_desc(),
		},
		{
			id: "follow",
			title: m.landing_organic_card2_title(),
			description: m.landing_organic_card2_desc(),
		},
		{
			id: "share",
			title: m.landing_organic_card3_title(),
			description: m.landing_organic_card3_desc(),
		},
	];

	return (
		<section
			id="de-ce"
			aria-labelledby="founder-story-heading"
			className="scroll-mt-20 max-w-5xl mx-auto px-4 md:px-6 py-16 md:py-22 space-y-14"
		>
			<div className="max-w-3xl mx-auto text-center space-y-5">
				<h2
					id="founder-story-heading"
					className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground text-balance"
				>
					{m.landing_story_title()}
				</h2>
				<p className="text-base sm:text-lg leading-relaxed text-foreground/80 text-pretty">
					{m.landing_story_body()}
				</p>
			</div>

			<div className="rounded-3xl md:rounded-4xl bg-brand-cream border border-border/60 px-6 py-10 sm:px-10 sm:py-14 flex flex-col items-center text-center gap-8">
				<div className="max-w-2xl space-y-3.5">
					<h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground text-balance">
						{m.landing_organic_title()}
					</h3>
					<p className="text-base sm:text-[17px] leading-relaxed text-foreground/80 text-pretty">
						{m.landing_organic_p1()}
					</p>
					<p className="text-base sm:text-[17px] leading-relaxed text-foreground/80 text-pretty">
						{m.landing_organic_p2()}
					</p>
				</div>

				<div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
					{actionCards.map((card) => (
						<Card
							key={card.id}
							className="rounded-2xl bg-card border-border p-6 gap-2 shadow-none"
						>
							<h4 className="text-lg font-bold text-foreground">
								{card.title}
							</h4>
							<p className="text-sm sm:text-[15px] text-foreground/80 leading-relaxed">
								{card.description}
							</p>
						</Card>
					))}
				</div>

				<div className="flex flex-wrap items-center justify-center gap-3.5">
					{canInstall && (
						<Button
							type="button"
							aria-disabled={isInstalling || undefined}
							onClick={triggerInstall}
							className="h-auto min-h-12 px-7 py-3.5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-sm sm:text-base font-extrabold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
						>
							<Download className="w-4 h-4 shrink-0" aria-hidden="true" />
							<span>
								{isInstalling
									? m.pwa_install_installing()
									: m.pwa_install_button()}
							</span>
						</Button>
					)}

					<Button
						asChild
						variant="outline"
						className="h-auto min-h-12 px-7 py-3.5 rounded-full border-2 border-primary bg-transparent hover:bg-primary/8 text-primary hover:text-primary text-sm sm:text-base font-bold shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
					>
						<a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
							<InstagramIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
							<span>{m.landing_organic_instagram_cta()}</span>
						</a>
					</Button>
				</div>
			</div>
		</section>
	);
}
