import { getLocale } from "#/paraglide/runtime.js";

export const PRODUCTION_ORIGIN = "https://pickitwell.ro";
export const OG_IMAGE_URL = `${PRODUCTION_ORIGIN}/og-image.png`;
export const OG_IMAGE_WIDTH = "1200";
export const OG_IMAGE_HEIGHT = "630";

export function normalizePathname(pathname: string): string {
	const trimmed = pathname.trim();
	if (!trimmed || trimmed === "/") return "/";
	const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
	return withLeadingSlash.replace(/\/+$/, "") || "/";
}

export function getCanonicalUrl(pathname: string): string {
	const normalized = normalizePathname(pathname);
	return `${PRODUCTION_ORIGIN}${normalized}`;
}

export function getPublicSsrHeaders(
	isSignedIn: boolean,
): Record<string, string> {
	return {
		"Cache-Control": isSignedIn ? "private, no-store" : "private, no-cache",
	};
}

type BuildSeoHeadInput = {
	title: string;
	description?: string;
	pathname?: string;
	noindex?: boolean;
	image?: string;
	imageAlt?: string;
	ogType?: "website" | "article";
	jsonLd?: ReadonlyArray<Record<string, unknown>>;
};

function serializeJsonLd(payload: Record<string, unknown>): string {
	return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export function buildSeoHead({
	title,
	description,
	pathname = "/",
	noindex = false,
	image = OG_IMAGE_URL,
	imageAlt = "PickItWell",
	ogType = "website",
	jsonLd = [],
}: BuildSeoHeadInput) {
	const locale = getLocale();
	const ogLocale = locale === "en" ? "en_US" : "ro_RO";
	const ogLocaleAlternate = locale === "en" ? "ro_RO" : "en_US";
	const canonicalUrl = getCanonicalUrl(pathname);

	const meta: Array<Record<string, string>> = [
		{ title },
		{
			name: "robots",
			content: noindex ? "noindex, nofollow" : "index, follow",
		},
	];

	if (description) {
		meta.push({ name: "description", content: description });
	}

	if (!noindex) {
		meta.push(
			{ property: "og:type", content: ogType },
			{ property: "og:site_name", content: "PickItWell" },
			{ property: "og:title", content: title },
			...(description
				? [{ property: "og:description", content: description }]
				: []),
			{ property: "og:url", content: canonicalUrl },
			{ property: "og:image", content: image },
			{ property: "og:image:width", content: OG_IMAGE_WIDTH },
			{ property: "og:image:height", content: OG_IMAGE_HEIGHT },
			{ property: "og:image:alt", content: imageAlt },
			{ property: "og:locale", content: ogLocale },
			{ property: "og:locale:alternate", content: ogLocaleAlternate },
			{ name: "twitter:card", content: "summary_large_image" },
			{ name: "twitter:title", content: title },
			...(description
				? [{ name: "twitter:description", content: description }]
				: []),
			{ name: "twitter:image", content: image },
		);
	}

	const links = noindex
		? []
		: [
				{
					rel: "canonical",
					href: canonicalUrl,
				},
			];

	const scripts = jsonLd.map((entry) => ({
		type: "application/ld+json",
		children: serializeJsonLd(entry),
	}));

	return {
		meta,
		links,
		scripts,
	};
}

export function buildHomeJsonLd({
	description,
}: {
	description: string;
}): Array<Record<string, unknown>> {
	return [
		{
			"@context": "https://schema.org",
			"@type": "Organization",
			name: "PickItWell",
			url: PRODUCTION_ORIGIN,
			logo: `${PRODUCTION_ORIGIN}/pickitwell-logo.png`,
			email: "hello@pickitwell.ro",
			sameAs: [
				"https://www.instagram.com/pickitwell",
				"https://www.facebook.com/groups/773704136519369",
				"https://www.facebook.com/profile.php?id=61595898309388",
			],
		},
		{
			"@context": "https://schema.org",
			"@type": "WebSite",
			name: "PickItWell",
			url: `${PRODUCTION_ORIGIN}/`,
			inLanguage: "ro",
		},
		{
			"@context": "https://schema.org",
			"@type": "WebApplication",
			name: "PickItWell",
			url: `${PRODUCTION_ORIGIN}/`,
			applicationCategory: "ShoppingApplication",
			operatingSystem: "Web",
			inLanguage: "ro",
			description,
			offers: {
				"@type": "Offer",
				price: "0",
				priceCurrency: "RON",
			},
		},
	];
}

export function buildLegalPageJsonLd({
	title,
	description,
	pathname,
	breadcrumbLabel,
}: {
	title: string;
	description: string;
	pathname: string;
	breadcrumbLabel: string;
}): Array<Record<string, unknown>> {
	const pageUrl = getCanonicalUrl(pathname);

	return [
		{
			"@context": "https://schema.org",
			"@type": "WebPage",
			name: title,
			description,
			url: pageUrl,
			inLanguage: getLocale(),
			isPartOf: {
				"@type": "WebSite",
				name: "PickItWell",
				url: `${PRODUCTION_ORIGIN}/`,
			},
		},
		{
			"@context": "https://schema.org",
			"@type": "BreadcrumbList",
			itemListElement: [
				{
					"@type": "ListItem",
					position: 1,
					name: "PickItWell",
					item: `${PRODUCTION_ORIGIN}/`,
				},
				{
					"@type": "ListItem",
					position: 2,
					name: breadcrumbLabel,
					item: pageUrl,
				},
			],
		},
	];
}
