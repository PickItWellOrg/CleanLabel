import { Link } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { Card } from "#/components/ui/card";
import { ScoreBadge } from "#/components/ui/score-badge";
import { m } from "#/paraglide/messages.js";
import type { LandingRecentProduct } from "#/server/landing-functions";

function formatStoreSummary(storeNames: readonly string[]): string | null {
	if (storeNames.length === 0) return null;
	if (storeNames.length === 1) return storeNames[0];
	return `${storeNames[0]} +${storeNames.length - 1}`;
}

function LandingProductCard({
	product,
	isSignedIn,
}: {
	product: LandingRecentProduct;
	isSignedIn: boolean;
}) {
	const storeSummary = formatStoreSummary(product.storeNames);

	const cardContent = (
		<Card className="h-full rounded-2xl bg-card border-border p-3.5 gap-2.5 shadow-[0_2px_8px_rgba(27,67,50,0.03)] group-hover:shadow-[0_10px_24px_rgba(27,67,50,0.08)] group-hover:border-[#D4CCB8] dark:group-hover:border-[#365043] group-hover:-translate-y-0.5 group-active:scale-[0.99] transition-all duration-200">
			<div className="h-40 w-full rounded-xl bg-[#F5F1E8] dark:bg-[#1A2821] overflow-hidden flex items-center justify-center border border-[#F5F1E8] dark:border-[#24362D]/80">
				{product.imageFrontUrl ? (
					<img
						src={product.imageFrontUrl}
						alt={product.name}
						width={320}
						height={160}
						loading="lazy"
						decoding="async"
						className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
					/>
				) : (
					<div className="flex flex-col items-center gap-1.5 text-[#9AA09A] dark:text-slate-500">
						<Package
							className="w-7 h-7 opacity-60"
							strokeWidth={1.5}
							aria-hidden="true"
						/>
						<span className="text-xs font-medium">{m.common_no_image()}</span>
					</div>
				)}
			</div>

			<div className="flex flex-col gap-1.5 flex-1">
				<div className="pt-0.5">
					<ScoreBadge score={product.score} size="sm" />
				</div>

				<h3 className="text-[15px] font-bold text-[#1B3328] dark:text-[#EDF2EE] line-clamp-2 leading-snug group-hover:text-[#1B4332] dark:group-hover:text-emerald-300 transition-colors">
					{product.name}
				</h3>

				{storeSummary && (
					<p className="mt-auto pt-0.5 text-[13px] font-medium text-muted-foreground truncate">
						{storeSummary}
					</p>
				)}
			</div>
		</Card>
	);

	const linkClassName =
		"group shrink-0 snap-start w-[250px] lg:w-auto lg:min-w-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332] dark:focus-visible:outline-[#FCE8C6]";

	if (isSignedIn) {
		return (
			<Link
				to="/app/products/$productId"
				params={{ productId: product.id }}
				className={linkClassName}
			>
				{cardContent}
			</Link>
		);
	}

	return (
		<Link to="/signup" className={linkClassName}>
			{cardContent}
		</Link>
	);
}

export function RecentProductsSection({
	products,
	isSignedIn,
}: {
	products: readonly LandingRecentProduct[];
	isSignedIn: boolean;
}) {
	if (products.length === 0) {
		return null;
	}

	return (
		<section
			id="adaugate-recent"
			aria-labelledby="recent-products-heading"
			className="scroll-mt-20 max-w-6xl mx-auto px-4 md:px-6 pt-14 sm:pt-16 md:pt-20"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-3">
				<h2
					id="recent-products-heading"
					className="display-title text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-[#1B4332] dark:text-[#FCE8C6] text-balance"
				>
					{m.landing_recent_title()}
				</h2>

				<Link
					to={isSignedIn ? "/app/search" : "/signup"}
					className="text-sm sm:text-base font-semibold text-[#1B4332] dark:text-[#D8AB54] underline underline-offset-4 hover:text-[#112A1F] dark:hover:text-[#FCE8C6] hover:decoration-2 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332] dark:focus-visible:outline-[#FCE8C6]"
				>
					{m.landing_recent_see_all()}
				</Link>
			</div>

			<div className="mt-6 flex gap-4 overflow-x-auto no-scrollbar -mx-4 px-4 scroll-px-4 pb-2 snap-x snap-mandatory lg:mx-0 lg:px-0 lg:scroll-px-0 lg:pb-0 lg:overflow-visible lg:grid lg:grid-cols-4 lg:gap-5">
				{products.map((product) => (
					<LandingProductCard
						key={product.id}
						product={product}
						isSignedIn={isSignedIn}
					/>
				))}
			</div>
		</section>
	);
}
