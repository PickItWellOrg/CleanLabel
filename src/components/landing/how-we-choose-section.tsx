import { Link } from "@tanstack/react-router";
import { Card } from "#/components/ui/card";
import { ScoreBadge } from "#/components/ui/score-badge";
import { m } from "#/paraglide/messages.js";

export function HowWeChooseSection() {
	const tiers = [
		{
			score: "gold" as const,
			description: m.landing_choose_tier_gold(),
		},
		{
			score: "silver" as const,
			description: m.landing_choose_tier_silver(),
		},
		{
			score: "bronze" as const,
			description: m.landing_choose_tier_bronze(),
		},
	];

	return (
		<section
			id="cum-alegem"
			aria-labelledby="how-we-choose-heading"
			className="scroll-mt-20 bg-brand-cream border-y border-border py-16 md:py-22"
		>
			<div className="max-w-6xl mx-auto px-4 md:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
				<div className="lg:col-span-6 space-y-4">
					<h2
						id="how-we-choose-heading"
						className="font-display text-3xl sm:text-4xl md:text-[2.65rem] font-bold tracking-tight leading-[1.1] text-foreground text-balance"
					>
						{m.landing_choose_title()}
					</h2>
					<p className="text-base sm:text-lg text-foreground/80 leading-relaxed text-pretty">
						{m.landing_choose_description()}
					</p>
					<div className="pt-1">
						<Link
							to="/metodologie"
							className="inline-flex items-center text-base font-semibold text-primary underline underline-offset-4 hover:text-brand-link hover:decoration-2 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
						>
							{m.landing_choose_methodology_link()}
						</Link>
					</div>
				</div>

				<div className="lg:col-span-6 space-y-3.5">
					{tiers.map((tier) => (
						<Card
							key={tier.score}
							className="rounded-2xl bg-card border-border/70 px-6 py-5 shadow-none flex-row items-center gap-5"
						>
							<ScoreBadge score={tier.score} size="md" />
							<span className="text-base sm:text-[17px] font-medium text-foreground">
								{tier.description}
							</span>
						</Card>
					))}

					<p className="pt-1.5 text-xs sm:text-[13px] text-muted-foreground leading-relaxed text-pretty">
						{m.landing_choose_footnote()}
					</p>
				</div>
			</div>
		</section>
	);
}
