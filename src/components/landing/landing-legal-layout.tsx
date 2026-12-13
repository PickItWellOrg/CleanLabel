import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Calendar, ChevronDown } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { DocumentArt } from "#/components/landing/document-art";
import {
	getLegalLastUpdatedDate,
	type InfoModalTopic,
	LEGAL_LAST_UPDATED_ISO,
	type LegalRoutePath,
} from "#/components/landing/landing-data";
import { LandingFooter } from "#/components/landing/landing-footer";
import { LandingHeader } from "#/components/landing/landing-header";
import { LandingInfoDialog } from "#/components/landing/landing-info-dialog";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from "#/components/ui/breadcrumb";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "#/components/ui/collapsible";
import { Separator } from "#/components/ui/separator";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

export interface LegalSectionTocItem {
	id: string;
	number: number;
	title: string;
}

interface LandingLegalLayoutProps {
	isSignedIn: boolean;
	from?: "profile";
	currentPath: LegalRoutePath;
	breadcrumbLabel: string;
	badgeLabel: string;
	title: string;
	subtitle: string;
	companionLink: {
		to: LegalRoutePath;
		label: string;
		description: string;
	};
	tocItems: readonly LegalSectionTocItem[];
	modalTopic: InfoModalTopic | null;
	onSelectModalTopic: (topic: InfoModalTopic | null) => void;
	children: React.ReactNode;
}

/**
 * Shared document shell for public legal/methodology pages
 * linked from the PickItWell landing page.
 */
export function LandingLegalLayout({
	isSignedIn,
	from,
	currentPath,
	breadcrumbLabel,
	badgeLabel,
	title,
	subtitle,
	companionLink,
	tocItems,
	modalTopic,
	onSelectModalTopic,
	children,
}: LandingLegalLayoutProps) {
	const headingId = useId();
	const lastUpdatedDate = getLegalLastUpdatedDate();
	const [activeId, setActiveId] = useState(tocItems[0]?.id);
	useEffect(() => {
		const sections = tocItems
			.map(({ id }) => document.getElementById(id))
			.reverse();
		function updateActiveSection() {
			// Match the section's 6rem anchor offset, allowing for scroll rounding.
			const atBottom =
				window.innerHeight + window.scrollY >=
				document.documentElement.scrollHeight - 2;
			const current = atBottom
				? sections[0]
				: sections.find(
						(section) => section && section.getBoundingClientRect().top <= 100,
					);
			setActiveId(current?.id ?? tocItems[0]?.id);
		}
		updateActiveSection();
		window.addEventListener("scroll", updateActiveSection, { passive: true });
		window.addEventListener("resize", updateActiveSection);
		return () => {
			window.removeEventListener("scroll", updateActiveSection);
			window.removeEventListener("resize", updateActiveSection);
		};
	}, [tocItems]);
	const { isStandalone } = usePwaInstall();

	const fromProfile = from === "profile";
	const backTo = fromProfile
		? ("/app/profile" as const)
		: isStandalone
			? ("/app" as const)
			: ("/" as const);
	const breadcrumbRootLabel = fromProfile ? m.nav_profile() : m.nav_home();
	const backButtonLabel = fromProfile
		? m.legal_back_to_profile()
		: isStandalone
			? m.legal_back_to_app()
			: m.legal_back_to_landing();
	const companionSearch = from ? { from } : undefined;

	return (
		<div
			id="top"
			className="min-h-screen flex flex-col bg-background text-foreground"
		>
			<a
				href="#main-content"
				className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand-forest focus:text-brand-forest-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:shadow-lg"
			>
				{m.common_skip_to_content()}
			</a>

			<LandingHeader isSignedIn={isSignedIn} isLandingPage={false} />

			{/* Forest Green Document Hero */}
			<section
				aria-labelledby={headingId}
				className="bg-brand-forest text-brand-forest-foreground border-b-2 border-brand-gold"
			>
				<div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pt-5 pb-9 sm:pb-10 space-y-5">
					<Breadcrumb aria-label={m.legal_breadcrumb_aria()}>
						<BreadcrumbList className="text-xs sm:text-sm text-brand-forest-foreground/80">
							<BreadcrumbItem>
								<BreadcrumbLink asChild>
									<Link
										to={backTo}
										className="text-brand-forest-foreground/80 hover:text-brand-forest-foreground hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground rounded-sm"
									>
										{breadcrumbRootLabel}
									</Link>
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-brand-forest-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbLink asChild>
									<Link
										to={currentPath}
										aria-current="page"
										className="font-bold text-brand-forest-foreground hover:text-brand-forest-foreground forced-colors:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground rounded-sm"
									>
										{breadcrumbLabel}
									</Link>
								</BreadcrumbLink>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>

					<div className="grid grid-cols-[1fr_auto] items-center gap-x-3 sm:gap-x-8 gap-y-3">
						<div className="min-w-0 space-y-2">
							<p className="font-bold text-brand-gold text-xs tracking-widest uppercase">
								{badgeLabel}
							</p>
							<h1
								id={headingId}
								className="font-display text-[clamp(1.45rem,6.6vw,2.4rem)] md:text-5xl lg:text-[3.5rem] font-semibold tracking-tight leading-[1.08] text-balance [overflow-wrap:anywhere]"
							>
								{title}
							</h1>
						</div>
						<div className="sm:row-span-3">
							<DocumentArt path={currentPath} />
						</div>
						<p className="max-sm:col-span-2 max-w-[63ch] text-base sm:text-lg text-brand-forest-foreground/90 leading-relaxed text-pretty">
							{subtitle}
						</p>
						<div className="max-sm:col-span-2 flex flex-wrap items-center gap-4 pt-2">
							<div className="flex items-center gap-2 text-sm text-brand-forest-foreground">
								<Calendar
									className="size-3.5 text-brand-gold shrink-0"
									aria-hidden="true"
								/>
								<span>
									{m.legal_last_updated()}{" "}
									<time dateTime={LEGAL_LAST_UPDATED_ISO}>
										{lastUpdatedDate}
									</time>
								</span>
							</div>

							<Button
								asChild
								className="h-auto min-h-9 gap-1.5 rounded-full bg-brand-gold hover:bg-brand-gold/90 text-brand-gold-foreground px-4 py-1.5 text-xs font-extrabold shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
							>
								<Link to={companionLink.to} search={companionSearch}>
									<span>{companionLink.label}</span>
									<ArrowRight
										className="size-3.5 shrink-0"
										aria-hidden="true"
									/>
								</Link>
							</Button>
						</div>
					</div>
				</div>
			</section>

			{/* Main Content + Table of Contents */}
			<main
				id="main-content"
				className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 lg:px-12 py-8 sm:py-10 md:py-14 scroll-mt-20"
			>
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-16 items-start">
					{/* Mobile Collapsible Table of Contents */}
					<div className="lg:hidden">
						<Card className="rounded-xl bg-brand-cream border-brand-gold/55 py-0 gap-0 overflow-hidden shadow-none">
							<Collapsible>
								<CollapsibleTrigger asChild>
									<Button
										type="button"
										variant="ghost"
										className="group w-full h-auto min-h-12 justify-between gap-3 rounded-none px-4 py-3.5 text-sm font-bold text-foreground hover:bg-secondary/50 hover:text-foreground whitespace-normal text-left"
									>
										<span>
											{m.legal_toc_mobile_summary({ count: tocItems.length })}
										</span>
										<ChevronDown
											className="size-4 text-muted-foreground shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
											aria-hidden="true"
										/>
									</Button>
								</CollapsibleTrigger>
								<CollapsibleContent>
									<nav
										aria-label={m.legal_toc_mobile_aria()}
										className="px-4 pb-4 pt-2 border-t border-border"
									>
										<TocLinksList items={tocItems} activeId={activeId} />
									</nav>
								</CollapsibleContent>
							</Collapsible>
						</Card>
					</div>

					{/* Desktop Sticky Sidebar */}
					<aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto space-y-6 p-1">
						<Card className="rounded-none bg-transparent border-none p-0 gap-4 shadow-none">
							<h2 className="text-2xl font-display font-semibold text-foreground text-balance">
								{m.legal_toc_title()}
							</h2>
							<nav aria-label={m.legal_toc_aria()}>
								<TocLinksList items={tocItems} activeId={activeId} />
							</nav>
						</Card>

						<Card className="rounded-lg bg-brand-cream border-brand-gold/50 p-5 gap-4 shadow-none">
							<div className="space-y-1.5">
								<p className="text-sm font-extrabold text-foreground">
									{companionLink.label}
								</p>
								<p className="text-xs text-foreground/80 leading-relaxed text-pretty">
									{companionLink.description}
								</p>
								<div className="pt-1">
									<Link
										to={companionLink.to}
										search={companionSearch}
										className="inline-flex items-center gap-1 text-xs font-bold text-primary underline underline-offset-4 hover:text-brand-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-sm"
									>
										<span>{m.legal_open_document()}</span>
										<ArrowRight
											className="w-3.5 h-3.5 shrink-0"
											aria-hidden="true"
										/>
									</Link>
								</div>
							</div>

							<Separator />

							<div className="space-y-1.5">
								<p className="text-xs font-semibold text-muted-foreground text-pretty">
									{m.legal_producer_note()}
								</p>
								<Button
									type="button"
									variant="link"
									onClick={() => onSelectModalTopic("contact")}
									className="h-auto p-0 justify-start whitespace-normal text-left text-xs font-bold text-brand-link underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-sm"
								>
									{m.legal_contact_team()}
								</Button>
							</div>
						</Card>
					</aside>

					{/* Main Legal Article */}
					<div className="lg:col-span-8 space-y-7 min-w-0 w-full max-w-[70ch] mx-auto">
						<article className="public-document">
							<div className="divide-y divide-brand-ochre/30">{children}</div>

							<div className="mt-8 pt-6 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted-foreground">
								<p className="text-pretty">
									{m.legal_last_updated()}{" "}
									<time
										dateTime={LEGAL_LAST_UPDATED_ISO}
										className="font-semibold text-foreground"
									>
										{lastUpdatedDate}
									</time>
								</p>
								<Button
									type="button"
									variant="link"
									onClick={() => onSelectModalTopic("contact")}
									className="h-auto p-0 justify-start sm:justify-end whitespace-normal text-xs font-bold text-brand-link hover:underline underline-offset-4 text-left sm:text-right focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-sm"
								>
									{m.legal_question_contact()}
								</Button>
							</div>
						</article>

						<div className="flex flex-wrap items-center justify-between gap-3">
							<Button
								asChild
								variant="outline"
								className="h-auto min-h-10 px-4 py-2 rounded-full border-border bg-card text-xs font-bold text-foreground hover:bg-secondary"
							>
								<Link to={backTo}>
									<ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
									<span>{backButtonLabel}</span>
								</Link>
							</Button>

							<Button
								asChild
								className="h-auto min-h-10 px-5 py-2 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold"
							>
								<Link to={companionLink.to} search={companionSearch}>
									<span>{companionLink.label}</span>
									<ArrowRight
										className="size-3.5 shrink-0"
										aria-hidden="true"
									/>
								</Link>
							</Button>
						</div>
					</div>
				</div>
			</main>

			<LandingFooter
				isSignedIn={isSignedIn}
				isLandingPage={false}
				from={from}
				onOpenInfoModal={(selected) => onSelectModalTopic(selected)}
			/>

			<LandingInfoDialog
				topic={modalTopic}
				isSignedIn={isSignedIn}
				onSelectTopic={(selected) => onSelectModalTopic(selected)}
				onClose={() => onSelectModalTopic(null)}
			/>
		</div>
	);
}

function TocLinksList({
	items,
	activeId,
}: {
	items: readonly LegalSectionTocItem[];
	activeId?: string;
}) {
	return (
		<ol className="space-y-1">
			{items.map((item) => (
				<li key={item.id}>
					<a
						href={`#${item.id}`}
						aria-current={activeId === item.id ? "location" : undefined}
						className="flex items-start gap-3 min-h-10 border-l-2 border-transparent aria-[current=location]:border-brand-ochre aria-[current=location]:bg-brand-cream aria-[current=location]:text-primary aria-[current=location]:font-extrabold px-3 py-2.5 text-sm font-semibold text-foreground/80 hover:bg-secondary/75 hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
					>
						<span className="tabular-nums font-bold text-primary shrink-0 min-w-5">
							{item.number}.
						</span>
						<span className="text-pretty leading-snug">{item.title}</span>
					</a>
				</li>
			))}
		</ol>
	);
}

/**
 * Numbered section block for legal and methodology documents.
 */
export function LegalSection({
	id,
	number,
	title,
	children,
}: {
	id: string;
	number: number;
	title: string;
	children: React.ReactNode;
}) {
	const headingId = `${id}-heading`;

	return (
		<section
			id={id}
			aria-labelledby={headingId}
			className="scroll-mt-24 py-8 first:pt-0 last:pb-0 space-y-4"
		>
			<h2
				id={headingId}
				className="flex gap-3 text-xl sm:text-2xl font-display font-semibold tracking-tight text-foreground text-balance"
			>
				<span className="shrink-0 text-brand-link tabular-nums">{number}.</span>{" "}
				{title}
			</h2>
			<div className="space-y-4 text-base leading-[1.8] text-foreground/90 break-words">
				{children}
			</div>
		</section>
	);
}
