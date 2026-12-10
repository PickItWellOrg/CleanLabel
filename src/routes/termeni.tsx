import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import {
	type InfoModalTopic,
	SUPPORT_EMAIL,
} from "#/components/landing/landing-data";
import {
	LandingLegalLayout,
	LegalSection,
	type LegalSectionTocItem,
} from "#/components/landing/landing-legal-layout";
import {
	buildLegalPageJsonLd,
	buildSeoHead,
	getPublicSsrHeaders,
} from "#/lib/seo";
import { m } from "#/paraglide/messages.js";
import { getSession } from "#/server/auth-functions";

function getTermsToc(): readonly LegalSectionTocItem[] {
	return [
		{ id: "acceptarea-termenilor", number: 1, title: m.terms_s1_title() },
		{ id: "scopul-serviciului", number: 2, title: m.terms_s2_title() },
		{ id: "contul-de-utilizator", number: 3, title: m.terms_s3_title() },
		{ id: "contributii-comunitate", number: 4, title: m.terms_s4_title() },
		{
			id: "proprietate-intelectuala",
			number: 5,
			title: m.terms_s5_title(),
		},
		{ id: "disponibilitate", number: 6, title: m.terms_s6_title() },
		{ id: "limitarea-raspunderii", number: 7, title: m.terms_s7_title() },
		{ id: "legea-aplicabila", number: 8, title: m.terms_s8_title() },
	];
}

const legalSearchSchema = z.object({
	from: z.enum(["profile"]).optional(),
});

export const Route = createFileRoute("/termeni")({
	validateSearch: legalSearchSchema,
	loader: async () => {
		try {
			const session = await getSession();
			return { isSignedIn: Boolean(session?.user) };
		} catch {
			return { isSignedIn: false };
		}
	},
	headers: ({ loaderData }) =>
		getPublicSsrHeaders(Boolean(loaderData?.isSignedIn)),
	gcTime: 0,
	preloadGcTime: 0,
	preloadStaleTime: 5_000,
	head: () => {
		const title = m.terms_meta_title();
		const description = m.terms_meta_description();
		return buildSeoHead({
			title,
			description,
			pathname: "/termeni",
			jsonLd: buildLegalPageJsonLd({
				title,
				description,
				pathname: "/termeni",
				breadcrumbLabel: m.terms_breadcrumb(),
			}),
		});
	},
	component: TermeniPage,
});

function TermeniPage() {
	const { isSignedIn } = Route.useLoaderData();
	const { from } = Route.useSearch();
	const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);
	const tocItems = getTermsToc();

	return (
		<LandingLegalLayout
			isSignedIn={isSignedIn}
			from={from}
			currentPath="/termeni"
			breadcrumbLabel={m.terms_breadcrumb()}
			badgeLabel={m.terms_badge()}
			title={m.terms_title()}
			subtitle={m.terms_subtitle()}
			companionLink={{
				to: "/disclaimer",
				label: m.terms_companion_label(),
				description: m.terms_companion_desc(),
			}}
			tocItems={tocItems}
			modalTopic={modalTopic}
			onSelectModalTopic={setModalTopic}
		>
			<LegalSection
				id="acceptarea-termenilor"
				number={1}
				title={m.terms_s1_title()}
			>
				<p className="text-pretty">{m.terms_s1_body()}</p>
			</LegalSection>

			<LegalSection
				id="scopul-serviciului"
				number={2}
				title={m.terms_s2_title()}
			>
				<p className="text-pretty">{m.terms_s2_body()}</p>
			</LegalSection>

			<LegalSection
				id="contul-de-utilizator"
				number={3}
				title={m.terms_s3_title()}
			>
				<p className="text-pretty">{m.terms_s3_body()}</p>
			</LegalSection>

			<LegalSection
				id="contributii-comunitate"
				number={4}
				title={m.terms_s4_title()}
			>
				<p className="text-pretty">{m.terms_s4_body()}</p>
			</LegalSection>

			<LegalSection
				id="proprietate-intelectuala"
				number={5}
				title={m.terms_s5_title()}
			>
				<p className="text-pretty">{m.terms_s5_body()}</p>
			</LegalSection>

			<LegalSection id="disponibilitate" number={6} title={m.terms_s6_title()}>
				<p className="text-pretty">{m.terms_s6_body()}</p>
			</LegalSection>

			<LegalSection
				id="limitarea-raspunderii"
				number={7}
				title={m.terms_s7_title()}
			>
				<p className="text-pretty">{m.terms_s7_body()}</p>
			</LegalSection>

			<LegalSection id="legea-aplicabila" number={8} title={m.terms_s8_title()}>
				<p className="text-pretty">
					{m.terms_s8_body()}{" "}
					<a
						href={`mailto:${SUPPORT_EMAIL}`}
						className="font-semibold text-[#1B4332] dark:text-[#FCE8C6] underline underline-offset-4 hover:text-[#2D5A44] rounded-sm"
					>
						{SUPPORT_EMAIL}
					</a>
					.
				</p>
			</LegalSection>
		</LandingLegalLayout>
	);
}
