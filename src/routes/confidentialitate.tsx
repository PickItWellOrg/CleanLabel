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

function getPrivacyToc(): readonly LegalSectionTocItem[] {
	return [
		{ id: "cine-suntem", number: 1, title: m.privacy_s1_title() },
		{ id: "ce-date-colectam", number: 2, title: m.privacy_s2_title() },
		{ id: "scop-si-temei", number: 3, title: m.privacy_s3_title() },
		{ id: "furnizori", number: 4, title: m.privacy_s4_title() },
		{ id: "fara-trackere", number: 5, title: m.privacy_s5_title() },
		{ id: "durata-stocarii", number: 6, title: m.privacy_s6_title() },
		{ id: "drepturile-gdpr", number: 7, title: m.privacy_s7_title() },
		{ id: "stergere-cont", number: 8, title: m.privacy_s8_title() },
	];
}

const legalSearchSchema = z.object({
	from: z.enum(["profile"]).optional(),
});

export const Route = createFileRoute("/confidentialitate")({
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
		const title = m.privacy_meta_title();
		const description = m.privacy_meta_description();
		return buildSeoHead({
			title,
			description,
			pathname: "/confidentialitate",
			jsonLd: buildLegalPageJsonLd({
				title,
				description,
				pathname: "/confidentialitate",
				breadcrumbLabel: m.privacy_breadcrumb(),
			}),
		});
	},
	component: ConfidentialitatePage,
});

function BulletList({ items }: { items: readonly string[] }) {
	return (
		<ul className="space-y-2 pl-1">
			{items.map((item) => (
				<li
					key={item}
					className="flex items-start gap-2.5 text-pretty leading-relaxed"
				>
					<span
						aria-hidden="true"
						className="mt-2 w-1.5 h-1.5 rounded-full bg-[#A67C37] dark:bg-[#D4AF6A] shrink-0"
					/>
					<span>{item}</span>
				</li>
			))}
		</ul>
	);
}

function ConfidentialitatePage() {
	const { isSignedIn } = Route.useLoaderData();
	const { from } = Route.useSearch();
	const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);
	const tocItems = getPrivacyToc();

	const dataItems = [
		m.privacy_s2_item1(),
		m.privacy_s2_item2(),
		m.privacy_s2_item3(),
		m.privacy_s2_item4(),
	] as const;

	const providerItems = [
		m.privacy_s4_item1(),
		m.privacy_s4_item2(),
		m.privacy_s4_item3(),
		m.privacy_s4_item4(),
	] as const;

	return (
		<LandingLegalLayout
			isSignedIn={isSignedIn}
			from={from}
			currentPath="/confidentialitate"
			breadcrumbLabel={m.privacy_breadcrumb()}
			badgeLabel={m.privacy_badge()}
			title={m.privacy_title()}
			subtitle={m.privacy_subtitle()}
			companionLink={{
				to: "/cookies",
				label: m.privacy_companion_label(),
				description: m.privacy_companion_desc(),
			}}
			tocItems={tocItems}
			modalTopic={modalTopic}
			onSelectModalTopic={setModalTopic}
		>
			<LegalSection id="cine-suntem" number={1} title={m.privacy_s1_title()}>
				<p className="text-pretty">
					{m.privacy_s1_body()}{" "}
					<a
						href={`mailto:${SUPPORT_EMAIL}`}
						className="font-semibold text-[#1B4332] dark:text-[#FCE8C6] underline underline-offset-4 hover:text-[#2D5A44] rounded-sm"
					>
						{SUPPORT_EMAIL}
					</a>
					.
				</p>
			</LegalSection>

			<LegalSection
				id="ce-date-colectam"
				number={2}
				title={m.privacy_s2_title()}
			>
				<p className="text-pretty">{m.privacy_s2_intro()}</p>
				<BulletList items={dataItems} />
			</LegalSection>

			<LegalSection id="scop-si-temei" number={3} title={m.privacy_s3_title()}>
				<p className="text-pretty">{m.privacy_s3_body()}</p>
			</LegalSection>

			<LegalSection id="furnizori" number={4} title={m.privacy_s4_title()}>
				<p className="text-pretty">{m.privacy_s4_intro()}</p>
				<BulletList items={providerItems} />
			</LegalSection>

			<LegalSection id="fara-trackere" number={5} title={m.privacy_s5_title()}>
				<p className="text-pretty">{m.privacy_s5_body()}</p>
			</LegalSection>

			<LegalSection
				id="durata-stocarii"
				number={6}
				title={m.privacy_s6_title()}
			>
				<p className="text-pretty">{m.privacy_s6_body()}</p>
			</LegalSection>

			<LegalSection
				id="drepturile-gdpr"
				number={7}
				title={m.privacy_s7_title()}
			>
				<p className="text-pretty">{m.privacy_s7_body()}</p>
			</LegalSection>

			<LegalSection id="stergere-cont" number={8} title={m.privacy_s8_title()}>
				<p className="text-pretty">{m.privacy_s8_body()}</p>
			</LegalSection>
		</LandingLegalLayout>
	);
}
