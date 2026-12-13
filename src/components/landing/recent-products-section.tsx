import { Link } from "@tanstack/react-router";
import { Package } from "lucide-react";
import { Card } from "#/components/ui/card";
import { ProductImage } from "#/components/ui/product-image";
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
		<Card className="h-full rounded-2xl bg-card border-border p-3.5 gap-2.5 shadow-card group-hover:shadow-card-hover group-hover:border-ring/40 group-hover:-translate-y-0.5 group-active:scale-[0.99] transition-all duration-200">
			<div className="h-40 w-full rounded-xl bg-secondary overflow-hidden flex items-center justify-center border border-border/70">
				{product.imageFrontUrl ? (
					<ProductImage
						src={product.imageFrontUrl}
						thumbhash={product.imageFrontThumbhash}
						alt={product.name}
						variant="thumb"
						responsive
						sizes="(max-width: 1024px) 250px, 260px"
						width={480}
						height={480}
						fit="cover"
						loading="lazy"
						className="w-full h-full group-hover:scale-105 transition-transform duration-500 motion-reduce:transition-none"
						fallback={
							<div className="flex flex-col items-center gap-1.5 text-muted-foreground">
								<Package
									className="w-7 h-7 opacity-60"
									strokeWidth={1.5}
									aria-hidden="true"
								/>
								<span className="text-xs font-medium">
									{m.common_no_image()}
								</span>
							</div>
						}
					/>
				) : (
					<div className="flex flex-col items-center gap-1.5 text-muted-foreground">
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

				<h3 className="text-[15px] font-bold text-foreground line-clamp-2 leading-snug group-hover:text-primary transition-colors">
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
		"group shrink-0 snap-start w-[250px] lg:w-auto lg:min-w-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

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
					className="font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-foreground text-balance"
				>
					{m.landing_recent_title()}
				</h2>

				<Link
					to={isSignedIn ? "/app/search" : "/signup"}
					className="text-sm sm:text-base font-semibold text-primary underline underline-offset-4 hover:text-brand-link hover:decoration-2 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
