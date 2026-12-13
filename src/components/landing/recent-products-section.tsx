import { Link } from "@tanstack/react-router";
import { ArrowUpRight, MapPin, Package } from "lucide-react";
import { type FocusEvent, useState } from "react";
import { ScoreBadge } from "#/components/ui/score-badge";
import { m } from "#/paraglide/messages.js";
import type { LandingRecentProduct } from "#/server/landing-functions";

function formatStoreSummary(storeNames: readonly string[]): string | null {
	if (storeNames.length === 0) return null;
	if (storeNames.length === 1) return storeNames[0];
	return `${storeNames[0]} +${storeNames.length - 1}`;
}

// A partially visible card can receive keyboard focus without the browser
// scrolling the rest of the photo and its caption into view.
function revealFocusedCard({ currentTarget }: FocusEvent<HTMLAnchorElement>) {
	if (currentTarget.matches(":focus-visible")) {
		currentTarget.scrollIntoView({
			block: "nearest",
			inline: "nearest",
			behavior: "instant",
		});
	}
}

function LandingProductCard({
	product,
	isSignedIn,
}: {
	product: LandingRecentProduct;
	isSignedIn: boolean;
}) {
	const storeSummary = formatStoreSummary(product.storeNames);

	const [failedImage, setFailedImage] = useState<string | null>(null);
	const cardContent = (
		<div className="h-full flex flex-col rounded-[1.4rem] border border-brand-ochre/20 bg-card p-2.5 shadow-card motion-safe:transition motion-safe:duration-200 group-hover:border-brand-ochre/50 group-hover:shadow-card-hover motion-safe:group-hover:-translate-y-1 motion-safe:group-focus-visible:-translate-y-1">
			<div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-secondary flex items-center justify-center">
				{product.imageFrontUrl && product.imageFrontUrl !== failedImage ? (
					<img
						src={product.imageFrontUrl}
						alt=""
						width={320}
						height={427}
						loading="lazy"
						decoding="async"
						onError={() => setFailedImage(product.imageFrontUrl)}
						className="w-full h-full object-contain"
					/>
				) : (
					<div className="flex flex-col items-center justify-center h-full gap-1.5 text-muted-foreground">
						<Package
							className="w-7 h-7 opacity-60"
							strokeWidth={1.5}
							aria-hidden="true"
						/>
						<span className="text-xs font-medium">{m.common_no_image()}</span>
					</div>
				)}
			</div>
			<div className="flex flex-col flex-1 items-start gap-2.5 px-2 pt-4 pb-2">
				<div className="flex items-center justify-between w-full">
					<ScoreBadge score={product.score} size="sm" />
					<ArrowUpRight
						aria-hidden="true"
						className="ml-auto size-5 text-brand-link"
					/>
				</div>
				<h3 className="line-clamp-2 max-w-full wrap-anywhere text-base font-extrabold leading-snug tracking-tight text-foreground group-hover:text-brand-link">
					{product.name}
				</h3>
				{storeSummary && (
					<p className="flex items-center gap-1.5 mt-auto text-sm font-medium max-w-full text-muted-foreground">
						<MapPin
							aria-hidden="true"
							className="size-4 shrink-0 text-brand-link"
						/>
						<span className="truncate">{storeSummary}</span>
					</p>
				)}
			</div>
		</div>
	);
	const linkClassName =
		"group shrink-0 snap-start w-[min(70vw,15rem)] lg:w-auto lg:min-w-0 rounded-[1.4rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

	if (isSignedIn) {
		return (
			<Link
				to="/app/products/$productId"
				params={{ productId: product.id }}
				className={linkClassName}
				onFocus={revealFocusedCard}
			>
				{cardContent}
			</Link>
		);
	}

	return (
		<Link to="/signup" className={linkClassName} onFocus={revealFocusedCard}>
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
			className="scroll-mt-16 bg-brand-cream py-12 md:py-18"
		>
			<div className="max-w-6xl mx-auto px-5 sm:px-8">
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

				<div className="mt-5 pt-3 flex gap-5 overflow-x-auto no-scrollbar -mx-4 px-4 scroll-px-4 pb-5 snap-x snap-mandatory lg:mx-0 lg:px-0 lg:scroll-px-0 lg:pb-0 lg:overflow-visible lg:grid lg:grid-cols-4">
					{products.map((product) => (
						<LandingProductCard
							key={product.id}
							product={product}
							isSignedIn={isSignedIn}
						/>
					))}
				</div>
			</div>
		</section>
	);
}
