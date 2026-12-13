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

function getCookiesToc(): readonly LegalSectionTocItem[] {
	return [
		{ id: "ce-sunt-cookieurile", number: 1, title: m.cookies_s1_title() },
		{ id: "cookieuri-folosite", number: 2, title: m.cookies_s2_title() },
		{ id: "cookieuri-nefolosite", number: 3, title: m.cookies_s3_title() },
		{ id: "control-cookieuri", number: 4, title: m.cookies_s4_title() },
		{ id: "contact-cookieuri", number: 5, title: m.cookies_s5_title() },
	];
}

const legalSearchSchema = z.object({
	from: z.enum(["profile"]).optional(),
});

export const Route = createFileRoute("/cookies")({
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
		const title = m.cookies_meta_title();
		const description = m.cookies_meta_description();
		return buildSeoHead({
			title,
			description,
			pathname: "/cookies",
			jsonLd: buildLegalPageJsonLd({
				title,
				description,
				pathname: "/cookies",
				breadcrumbLabel: m.cookies_breadcrumb(),
			}),
		});
	},
	component: CookiesPage,
});

function CookiesPage() {
	const { isSignedIn } = Route.useLoaderData();
	const { from } = Route.useSearch();
	const [modalTopic, setModalTopic] = useState<InfoModalTopic | null>(null);
	const tocItems = getCookiesToc();

	const functionalCookies = [
		{
			name: "better-auth.session_token",
			purpose: m.cookies_session_purpose(),
			duration: m.cookies_session_duration(),
		},
		{
			name: "PARAGLIDE_LOCALE",
			purpose: m.cookies_locale_purpose(),
			duration: m.cookies_locale_duration(),
		},
	] as const;

	return (
		<LandingLegalLayout
			isSignedIn={isSignedIn}
			from={from}
			currentPath="/cookies"
			breadcrumbLabel={m.cookies_breadcrumb()}
			badgeLabel={m.cookies_badge()}
			title={m.cookies_title()}
			subtitle={m.cookies_subtitle()}
			companionLink={{
				to: "/confidentialitate",
				label: m.cookies_companion_label(),
				description: m.cookies_companion_desc(),
			}}
			tocItems={tocItems}
			modalTopic={modalTopic}
			onSelectModalTopic={setModalTopic}
		>
			<LegalSection
				id="ce-sunt-cookieurile"
				number={1}
				title={m.cookies_s1_title()}
			>
				<p className="text-pretty">{m.cookies_s1_body()}</p>
			</LegalSection>

			<LegalSection
				id="cookieuri-folosite"
				number={2}
				title={m.cookies_s2_title()}
			>
				<p className="text-pretty">{m.cookies_s2_body()}</p>
				<dl className="sm:hidden divide-y divide-brand-gold/40 rounded-xl border border-brand-gold/40">
					{functionalCookies.map((cookie) => (
						<div key={cookie.name} className="space-y-1 px-4 py-4 text-sm">
							<dt className="text-xs font-bold text-brand-link">
								{m.cookies_table_col_name()}
							</dt>
							<dd className="font-mono font-semibold break-all">
								{cookie.name}
							</dd>
							<dt className="text-xs font-bold pt-2 text-brand-link">
								{m.cookies_table_col_purpose()}
							</dt>
							<dd>{cookie.purpose}</dd>
							<dt className="text-xs font-bold pt-2 text-brand-link">
								{m.cookies_table_col_duration()}
							</dt>
							<dd>{cookie.duration}</dd>
						</div>
					))}
				</dl>
				<div className="hidden sm:block overflow-x-auto rounded-2xl border border-border bg-background">
					<table className="w-full border-collapse text-left text-sm">
						<caption className="sr-only">{m.cookies_table_caption()}</caption>
						<thead>
							<tr className="border-b">
								<th
									scope="col"
									className="px-4 py-3 font-extrabold tracking-tight text-foreground"
								>
									{m.cookies_table_col_name()}
								</th>
								<th
									scope="col"
									className="px-4 py-3 font-extrabold tracking-tight text-foreground"
								>
									{m.cookies_table_col_purpose()}
								</th>
								<th
									scope="col"
									className="px-4 py-3 font-extrabold tracking-tight text-foreground"
								>
									{m.cookies_table_col_duration()}
								</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-border">
							{functionalCookies.map((cookie) => (
								<tr key={cookie.name}>
									<td className="px-4 py-4 align-top font-mono text-xs font-semibold text-foreground">
										{cookie.name}
									</td>
									<td className="px-4 py-4 align-top text-pretty">
										{cookie.purpose}
									</td>
									<td className="px-4 py-4 align-top text-xs font-medium text-foreground">
										{cookie.duration}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</LegalSection>

			<LegalSection
				id="cookieuri-nefolosite"
				number={3}
				title={m.cookies_s3_title()}
			>
				<p className="text-pretty">{m.cookies_s3_body()}</p>
			</LegalSection>

			<LegalSection
				id="control-cookieuri"
				number={4}
				title={m.cookies_s4_title()}
			>
				<p className="text-pretty">{m.cookies_s4_body()}</p>
			</LegalSection>

			<LegalSection
				id="contact-cookieuri"
				number={5}
				title={m.cookies_s5_title()}
			>
				<p className="text-pretty">
					{m.cookies_s5_body()}{" "}
					<a
						href={`mailto:${SUPPORT_EMAIL}`}
						className="font-semibold text-primary underline underline-offset-4 hover:text-brand-link rounded-sm"
					>
						{SUPPORT_EMAIL}
					</a>
					.
				</p>
			</LegalSection>
		</LandingLegalLayout>
	);
}
