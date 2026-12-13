import { Check, Download } from "lucide-react";
import comparingLabels from "#/assets/comparing-labels.webp";
import { INSTAGRAM_URL } from "#/components/landing/landing-data";
import { Button } from "#/components/ui/button";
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
			className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-16 md:py-24 space-y-16"
		>
			<div className="grid lg:grid-cols-[1.1fr_1fr] items-center gap-8 lg:gap-16">
				<div className="space-y-5">
					<h2
						id="founder-story-heading"
						className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground text-balance"
					>
						{m.landing_story_title()}
					</h2>
					<span
						aria-hidden="true"
						className="block font-display text-brand-ochre text-8xl h-9"
					>
						“
					</span>
					<p className="text-base sm:text-lg leading-relaxed text-foreground/80 text-pretty">
						{m.landing_story_body()}
					</p>
				</div>
				<img
					src={comparingLabels}
					width={1000}
					height={800}
					alt=""
					loading="lazy"
					decoding="async"
					className="w-full max-w-lg mx-auto rounded-3xl"
				/>
			</div>

			<div className="border-t border-brand-gold/60 pt-14 grid lg:grid-cols-2 gap-8 lg:gap-x-16 items-center">
				<div className="space-y-3.5">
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

				<ul className="lg:row-span-2 bg-brand-cream px-6 sm:px-9 py-3 divide-y divide-dashed divide-brand-ochre/50 border-y-2 border-brand-gold shadow-card lg:rotate-1">
					{actionCards.map((card) => (
						<li key={card.id} className="flex gap-4 py-6">
							<Check
								aria-hidden="true"
								className="shrink-0 size-7 border border-brand-ochre rounded-md p-1 text-primary"
							/>
							<div>
								<h4 className="text-lg font-bold text-foreground">
									{card.title}
								</h4>
								<p className="text-sm sm:text-[15px] text-foreground/80 leading-relaxed">
									{card.description}
								</p>
							</div>
						</li>
					))}
				</ul>

				<div className="flex flex-wrap items-center gap-3.5">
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
