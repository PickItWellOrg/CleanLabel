import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, ExternalLink, Flag, X } from "lucide-react";
import { useEffect, useRef } from "react";
import {
	getInfoModalTopicMap,
	getInfoModalTopics,
	getSocialLinks,
	type InfoModalTopic,
	SUPPORT_EMAIL,
} from "#/components/landing/landing-data";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { m } from "#/paraglide/messages.js";

export function LandingInfoDialog({
	topic,
	isSignedIn,
	onSelectTopic,
	onClose,
}: {
	topic: InfoModalTopic | null;
	isSignedIn: boolean;
	onSelectTopic: (topic: InfoModalTopic) => void;
	onClose: () => void;
}) {
	const infoModalTopics = getInfoModalTopics();
	const infoModalTopicMap = getInfoModalTopicMap();
	const socialLinks = getSocialLinks();

	const activeTopic: InfoModalTopic = topic ?? "contact";
	const activeConfig = infoModalTopicMap[activeTopic];
	const appCtaTarget = isSignedIn ? ("/app" as const) : ("/signup" as const);
	const appCtaLabel = isSignedIn
		? m.landing_header_cta_signed_in()
		: m.landing_final_cta_signed_out();
	const scrollContainerRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (topic === null) return;
		const container = scrollContainerRef.current;
		if (container) {
			container.scrollTop = 0;
		}
	}, [topic]);

	return (
		<Dialog
			open={topic !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent
				showCloseButton={false}
				className="flex flex-col gap-0 p-0 w-[calc(100%-1.5rem)] max-w-2xl sm:max-w-2xl h-[min(85dvh,36rem)] rounded-3xl border-border bg-card text-card-foreground shadow-2xl overflow-clip"
			>
				{/* Dialog Header */}
				<DialogHeader className="px-5 py-4 sm:px-6 min-h-[5.25rem] sm:min-h-0 border-b-2 border-brand-gold bg-brand-forest flex-row items-center justify-between gap-3 text-left shrink-0">
					<div className="min-w-0">
						<DialogTitle className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-brand-forest-foreground leading-snug">
							{activeConfig.title}
						</DialogTitle>
						<DialogDescription className="sr-only">
							{activeConfig.description}
						</DialogDescription>
					</div>
					<DialogClose asChild>
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label={m.common_close_dialog()}
							className="w-10 h-10 rounded-full bg-brand-forest border-brand-gold/50 text-brand-forest-foreground hover:text-brand-forest shrink-0"
						>
							<X className="w-4 h-4" aria-hidden="true" />
						</Button>
					</DialogClose>
				</DialogHeader>

				{/* Topic Tabs & Scrollable Body */}
				<Tabs
					value={activeTopic}
					onValueChange={(value) => onSelectTopic(value as InfoModalTopic)}
					className="flex-1 min-h-0 gap-0"
				>
					<div className="px-5 py-2.5 sm:px-6 border-b border-border/70 bg-card shrink-0">
						<TabsList
							aria-label={m.landing_modal_tabs_aria()}
							className="h-auto w-full justify-start bg-transparent p-0 rounded-none flex items-center gap-1.5 overflow-x-auto no-scrollbar"
						>
							{infoModalTopics.map((item) => (
								<TabsTrigger
									key={item.id}
									value={item.id}
									className="shrink-0 rounded-full px-3 py-1.5 text-sm font-bold shadow-none bg-background text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none"
								>
									{item.shortLabel}
								</TabsTrigger>
							))}
						</TabsList>
					</div>

					<div
						ref={scrollContainerRef}
						className="landing-dialog-scroll flex-1 min-h-0 overflow-y-auto text-sm sm:text-base leading-relaxed text-foreground/90"
					>
						<div className="p-5 sm:p-6">
							<TabsContent value="raporteaza" className="space-y-4">
								<div className="rounded-2xl bg-brand-cream border border-border p-4 flex items-start gap-3">
									<Flag
										className="w-5 h-5 text-brand-ochre shrink-0 mt-0.5"
										aria-hidden="true"
									/>
									<p className="text-xs sm:text-sm text-foreground">
										{m.landing_modal_report_callout()}
									</p>
								</div>

								<div className="space-y-2.5">
									<h3 className="text-sm font-extrabold text-foreground">
										{m.landing_modal_report_steps_title()}
									</h3>
									<ol className="space-y-2.5">
										<li className="border-b border-brand-ochre/30 pb-3.5 flex items-start gap-3">
											<span
												aria-hidden="true"
												className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
											>
												1
											</span>
											<span>{m.landing_modal_report_step1()}</span>
										</li>
										<li className="border-b border-brand-ochre/30 pb-3.5 flex items-start gap-3">
											<span
												aria-hidden="true"
												className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
											>
												2
											</span>
											<span>
												{m.landing_modal_report_step2_prefix()}{" "}
												<strong className="font-bold text-foreground">
													{m.landing_modal_report_label()}
												</strong>
												.
											</span>
										</li>
										<li className="border-b border-brand-ochre/30 pb-3.5 flex items-start gap-3">
											<span
												aria-hidden="true"
												className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
											>
												3
											</span>
											<span>{m.landing_modal_report_step3()}</span>
										</li>
									</ol>
								</div>

								<p className="text-xs text-muted-foreground">
									{m.landing_modal_report_general()}
								</p>

								<div className="flex flex-wrap items-center gap-2.5 pt-1">
									<Button
										asChild
										className="h-auto min-h-10 px-5 py-2 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold"
									>
										<Link to={appCtaTarget} onClick={onClose}>
											<span>{appCtaLabel}</span>
											<ArrowRight
												className="w-4 h-4 shrink-0"
												aria-hidden="true"
											/>
										</Link>
									</Button>
									<Button
										type="button"
										variant="outline"
										onClick={() => onSelectTopic("contact")}
										className="h-auto min-h-10 px-4 py-2 rounded-full border-border bg-background text-xs font-bold text-foreground hover:bg-secondary"
									>
										{m.landing_modal_report_contact_btn()}
									</Button>
								</div>
							</TabsContent>

							<TabsContent value="contact" className="space-y-4">
								<p>{m.landing_modal_contact_intro()}</p>
								<ul className="space-y-2">
									{socialLinks.map((item) => {
										const { Icon } = item;
										return (
											<li key={item.id}>
												<a
													href={item.href}
													target="_blank"
													rel="noopener noreferrer"
													className="flex items-center justify-between gap-3 border-b border-brand-ochre/30 hover:bg-brand-cream px-2 py-3.5 text-sm font-bold text-foreground transition-colors"
												>
													<span className="flex items-center gap-2.5">
														<Icon
															className="w-4 h-4 text-brand-ochre"
															aria-hidden="true"
														/>
														<span>{item.label}</span>
													</span>
													<ExternalLink
														className="w-4 h-4 text-muted-foreground"
														aria-hidden="true"
													/>
												</a>
											</li>
										);
									})}
								</ul>
								<p className="text-xs text-muted-foreground">
									{m
										.landing_modal_contact_support_email({
											email: "",
										})
										.trim()}{" "}
									<a
										href={`mailto:${SUPPORT_EMAIL}`}
										className="font-bold text-primary underline underline-offset-4 hover:text-brand-link"
									>
										{SUPPORT_EMAIL}
									</a>
								</p>
							</TabsContent>
						</div>
					</div>
				</Tabs>

				{/* Dialog Footer */}
				<DialogFooter className="px-5 py-3.5 sm:px-6 border-t border-brand-gold/40 bg-brand-cream flex-row items-center justify-between sm:justify-between gap-3 shrink-0">
					<span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
						<AlertTriangle
							className="w-3.5 h-3.5 shrink-0"
							aria-hidden="true"
						/>
						<span>{m.landing_modal_indicative_note()}</span>
					</span>
					<DialogClose asChild>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="h-auto min-h-9 px-4 py-1.5 rounded-full border-border bg-card text-xs font-bold text-foreground hover:bg-secondary"
						>
							{m.common_close()}
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
