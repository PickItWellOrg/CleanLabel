import { Link } from "@tanstack/react-router";
import { BrandLogo } from "#/components/brand-logo";
import {
	getFooterExploreLinks,
	getFooterLegalLinks,
	getSocialLinks,
	type InfoModalTopic,
} from "#/components/landing/landing-data";
import { Button } from "#/components/ui/button";
import { Separator } from "#/components/ui/separator";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

export function LandingFooter({
	onOpenInfoModal,
	isSignedIn,
	isLandingPage = true,
	from,
}: {
	onOpenInfoModal: (topic: InfoModalTopic) => void;
	isSignedIn: boolean;
	isLandingPage?: boolean;
	from?: "profile";
}) {
	const socialLinks = getSocialLinks();
	const footerExploreLinks = getFooterExploreLinks();
	const footerLegalLinks = getFooterLegalLinks();
	const { isStandalone } = usePwaInstall();
	const hideMarketingLinks = !isLandingPage && isStandalone;
	const ctaTarget = isSignedIn ? ("/app" as const) : ("/signup" as const);
	const ctaLabel = isSignedIn
		? m.landing_header_cta_signed_in()
		: m.landing_final_cta_signed_out();

	const brandClassName =
		"inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold";
	const brandContent = <BrandLogo surface="dark" size="lg" loading="lazy" />;
	const exploreLinkClassName =
		"inline-flex items-center py-1 text-brand-forest-foreground/85 hover:text-brand-forest-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold rounded-sm";
	const legalLinkClassName =
		"inline-flex items-center py-1 text-left text-brand-forest-foreground/85 hover:text-brand-forest-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold rounded-sm";

	return (
		<footer className="bg-brand-forest text-brand-forest-foreground border-t border-brand-forest-foreground/10">
			<div className="max-w-6xl mx-auto px-4 md:px-6 py-12 md:py-16">
				<div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10">
					{/* Column 1 – PickItWell */}
					<div className="md:col-span-5 space-y-4">
						{isLandingPage ? (
							<a href="#top" className={brandClassName}>
								{brandContent}
							</a>
						) : (
							<Link
								to={hideMarketingLinks ? "/app" : "/"}
								className={brandClassName}
							>
								{brandContent}
							</Link>
						)}

						<p className="text-sm text-brand-forest-foreground/78 leading-relaxed max-w-sm">
							{m.landing_footer_tagline()}
						</p>

						<ul className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
							{socialLinks.map((social) => {
								const { Icon } = social;
								return (
									<li key={social.id}>
										<a
											href={social.href}
											target="_blank"
											rel="noopener noreferrer"
											className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold text-brand-forest-foreground/82 hover:text-brand-forest-foreground underline-offset-4 hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold rounded-sm"
										>
											<Icon
												className="w-3.5 h-3.5 text-brand-gold shrink-0"
												aria-hidden="true"
											/>
											<span>{social.label}</span>
										</a>
									</li>
								);
							})}
						</ul>
					</div>

					{/* Column 2 – Explore */}
					<div className="md:col-span-3 space-y-3">
						<h2 className="text-xs font-bold uppercase tracking-wider text-brand-forest-foreground/65">
							{m.landing_footer_explore_heading()}
						</h2>
						<ul className="space-y-2 text-sm font-semibold">
							{!hideMarketingLinks &&
								footerExploreLinks.map((item) => (
									<li key={item.href}>
										{isLandingPage ? (
											<a href={item.href} className={exploreLinkClassName}>
												{item.label}
											</a>
										) : (
											<Link
												to="/"
												hash={item.hash}
												className={exploreLinkClassName}
											>
												{item.label}
											</Link>
										)}
									</li>
								))}
							<li>
								<Link
									to={ctaTarget}
									className="inline-flex items-center py-1 text-brand-gold hover:text-brand-gold/85 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-gold rounded-sm"
								>
									{ctaLabel}
								</Link>
							</li>
						</ul>
					</div>

					{/* Column 3 – Support & Legal */}
					<div className="md:col-span-4 space-y-3">
						<h2 className="text-xs font-bold uppercase tracking-wider text-brand-forest-foreground/65">
							{m.landing_footer_support_heading()}
						</h2>
						<ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-1.5 text-sm font-semibold">
							{footerLegalLinks.map((item) => (
								<li key={item.kind === "route" ? item.to : item.topicId}>
									{item.kind === "route" ? (
										<Link
											to={item.to}
											search={from ? { from } : undefined}
											className={legalLinkClassName}
											activeProps={{
												className:
													"text-brand-gold underline underline-offset-4",
											}}
										>
											{item.label}
										</Link>
									) : (
										<Button
											type="button"
											variant="link"
											onClick={() => onOpenInfoModal(item.topicId)}
											className={`${legalLinkClassName} h-auto px-0 py-1 justify-start whitespace-normal text-left font-semibold`}
										>
											{item.label}
										</Button>
									)}
								</li>
							))}
						</ul>
					</div>
				</div>

				<Separator className="mt-10 mb-6 bg-brand-forest-foreground/12" />

				{/* TODO: Add/replace with client legal entity details once provided:
				© 2026 [denumirea firmei], CUI [număr], [sediul], [e-mail]. Toate drepturile rezervate. */}
				<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-brand-forest-foreground/68">
					<p>{m.landing_footer_copyright()}</p>
				</div>
			</div>
		</footer>
	);
}
