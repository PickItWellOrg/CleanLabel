import { HeroPhoneDemo } from "#/components/landing/hero-phone-demo";
import { m } from "#/paraglide/messages.js";

export function HowItWorksSection({
	mainCategoryCount,
}: {
	mainCategoryCount: number;
}) {
	const steps = [
		{
			number: 1,
			title: m.landing_step1_title(),
			description:
				mainCategoryCount > 0
					? m.landing_step1_description({ count: mainCategoryCount })
					: m.landing_step1_description_fallback(),
		},
		{
			number: 2,
			title: m.landing_step2_title(),
			description: m.landing_step2_description(),
		},
		{
			number: 3,
			title: m.landing_step3_title(),
			description: m.landing_step3_description(),
		},
	];

	return (
		<section
			id="cum-functioneaza"
			aria-labelledby="how-it-works-heading"
			className="scroll-mt-16 max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-2 items-center gap-12 lg:gap-20"
		>
			<div className="max-w-xl mx-auto">
				<div className="space-y-3">
					<h2
						id="how-it-works-heading"
						className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-foreground text-balance"
					>
						{m.landing_how_title()}
					</h2>
					<p className="text-base sm:text-lg text-foreground/80 font-medium leading-relaxed text-pretty">
						{m.landing_how_subtitle()}
					</p>
				</div>

				<ol className="mt-10 space-y-8">
					{steps.map((step) => (
						<li
							key={step.number}
							className="relative flex gap-5 items-start after:absolute after:top-12 after:left-6 after:-bottom-8 after:w-px after:bg-brand-gold last:after:hidden"
						>
							<span
								aria-hidden="true"
								className="size-12 flex items-center justify-center shrink-0 rounded-full border border-brand-gold text-primary font-display text-2xl"
							>
								{step.number}
							</span>
							<div>
								<h3 className="text-xl font-bold tracking-tight">
									{step.title}
								</h3>
								<p className="mt-1 leading-relaxed text-foreground/80">
									{step.description}
								</p>
							</div>
						</li>
					))}
				</ol>
			</div>
			<div className="relative isolate mx-auto w-full max-w-[31rem]">
				<div
					aria-hidden="true"
					className="absolute -z-10 inset-0 bg-radial-[ellipse_at_center] from-brand-gold/20 via-brand-cream to-transparent to-70%"
				/>
				<svg
					aria-hidden="true"
					viewBox="0 0 64 72"
					fill="none"
					stroke="currentColor"
					strokeLinecap="round"
					strokeWidth="5"
					className="absolute top-2 right-[1%] hidden lg:block w-[11%] text-brand-gold"
				>
					<path d="M7 31L16 8M23 43L48 21M32 59L60 55" />
				</svg>
				<HeroPhoneDemo />
			</div>
		</section>
	);
}
