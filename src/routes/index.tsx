import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useId, useState } from "react";
import { FinalCtaSection } from "#/components/landing/final-cta-section";
import { FounderStorySection } from "#/components/landing/founder-story-section";
import { HeroSection } from "#/components/landing/hero-section";
import { HowItWorksSection } from "#/components/landing/how-it-works-section";
import { HowWeChooseSection } from "#/components/landing/how-we-choose-section";
import type { InfoModalTopic } from "#/components/landing/landing-data";
import { LandingFooter } from "#/components/landing/landing-footer";
import { LandingHeader } from "#/components/landing/landing-header";
import { RecentProductsSection } from "#/components/landing/recent-products-section";
import { isStandalonePwa, usePwaInstall } from "#/lib/pwa-install";
import { buildHomeJsonLd, buildSeoHead, getPublicSsrHeaders } from "#/lib/seo";
import { m } from "#/paraglide/messages.js";
import { getSession } from "#/server/auth-functions";
import { getLandingData } from "#/server/landing-functions";

const LandingInfoDialog = lazy(() =>
	import("#/components/landing/landing-info-dialog").then((mod) => ({
		default: mod.LandingInfoDialog,
	})),
);

export const Route = createFileRoute("/")({
	beforeLoad: () => {
		if (typeof window !== "undefined" && isStandalonePwa()) {
			throw redirect({ to: "/app", replace: true });
		}
	},
	loader: async () => {
		const [session, landingData] = await Promise.all([
			getSession().catch(() => null),
			getLandingData().catch(() => ({
				recentProducts: [],
				mainCategoryCount: 0,
			})),
		]);

		return {
			isSignedIn: Boolean(session?.user),
			recentProducts: landingData.recentProducts,
			mainCategoryCount: landingData.mainCategoryCount,
		};
	},
	headers: ({ loaderData }) =>
		getPublicSsrHeaders(Boolean(loaderData?.isSignedIn)),
	gcTime: 0,
	preloadGcTime: 0,
	preloadStaleTime: 5_000,
	head: () => {
		const title = m.landing_meta_title();
		const description = m.landing_meta_description();
		const seo = buildSeoHead({
			title,
			description,
			pathname: "/",
			jsonLd: buildHomeJsonLd({ description }),
		});
		return {
			...seo,
			scripts: [
				{
					children:
						"try{if(window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true){window.location.replace('/app');}}catch{}",
				},
				...seo.scripts,
			],
		};
	},
	component: LandingPage,
});

function LandingPage() {
	const { isSignedIn, recentProducts, mainCategoryCount } =
		Route.useLoaderData();
	const { isStandalone } = usePwaInstall();
	const navigate = useNavigate();

	const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);
	const [hasOpenedModal, setHasOpenedModal] = useState(false);
	const heroHeadingId = useId();

	const handleSelectModalTopic = (topic: InfoModalTopic) => {
		setHasOpenedModal(true);
		setModalTopic(topic);
	};

	useEffect(() => {
		if (isStandalone) {
			navigate({ to: "/app", replace: true });
		}
	}, [isStandalone, navigate]);

	if (isStandalone) {
		return null;
	}

	return (
		<div
			id="top"
			className="min-h-screen flex flex-col bg-background text-foreground"
		>
			<a
				href={`#${heroHeadingId}`}
				className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-brand-forest focus:text-brand-forest-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:shadow-lg"
			>
				{m.common_skip_to_content()}
			</a>

			<LandingHeader isSignedIn={isSignedIn} />

			<main className="flex-1">
				<HeroSection heroHeadingId={heroHeadingId} isSignedIn={isSignedIn} />
				<RecentProductsSection
					products={recentProducts}
					isSignedIn={isSignedIn}
				/>
				<HowItWorksSection mainCategoryCount={mainCategoryCount} />
				<HowWeChooseSection />
				<FounderStorySection />
				<FinalCtaSection isSignedIn={isSignedIn} />
			</main>

			<LandingFooter
				isSignedIn={isSignedIn}
				onOpenInfoModal={handleSelectModalTopic}
			/>

			{hasOpenedModal && (
				<Suspense fallback={null}>
					<LandingInfoDialog
						topic={modalTopic}
						isSignedIn={isSignedIn}
						onSelectTopic={handleSelectModalTopic}
						onClose={() => setModalTopic(null)}
					/>
				</Suspense>
			)}
		</div>
	);
}
