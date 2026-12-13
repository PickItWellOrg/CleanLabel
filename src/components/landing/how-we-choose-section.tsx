import { Link } from "@tanstack/react-router";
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
			className="scroll-mt-20 bg-brand-cream border-y border-brand-gold/35 py-16 md:py-22"
		>
			<div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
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

				<div className="lg:col-span-6 space-y-5">
					<div className="relative bg-card rounded-xl border-4 border-double border-brand-ochre/70 px-5 sm:px-8 py-6 shadow-card">
						<span
							aria-hidden="true"
							className="absolute inset-x-0 top-0 -translate-y-1/2 text-brand-ochre mx-auto bg-card rounded-full border border-brand-gold size-8 grid place-items-center"
						>
							<svg
								aria-hidden="true"
								viewBox="0 0 32 32"
								className="size-6"
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
								strokeLinecap="round"
							>
								<path d="M4 23Q12 23 16 15Q19 9 27 7M14 18Q6 16 8 7Q16 10 14 18ZM19 13Q23 3 28 5Q28 12 19 13ZM11 21Q19 16 24 22Q18 27 11 21Z" />
							</svg>
						</span>
						<div className="border-y-2 border-brand-forest divide-y divide-brand-ochre/45">
							{tiers.map((tier) => (
								<div
									key={tier.score}
									className="flex flex-wrap py-5 items-center gap-2 sm:gap-5"
								>
									<ScoreBadge
										score={tier.score}
										size="md"
										className="h-8 sm:h-10"
									/>
									<span className="flex-1 min-w-36 text-base sm:text-[17px] font-semibold text-foreground">
										{tier.description}
									</span>
								</div>
							))}
						</div>
					</div>
					<p className="text-sm text-muted-foreground leading-relaxed text-pretty">
						{m.landing_choose_footnote()}
					</p>
				</div>
			</div>
		</section>
	);
}
