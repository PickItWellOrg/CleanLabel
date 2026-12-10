import type { ComponentType, SVGProps } from "react";
import demoBronzeProduct from "#/assets/demo/demo-bronze-product.webp";
import demoGoldProduct from "#/assets/demo/demo-gold-product.webp";
import demoSilverProduct from "#/assets/demo/demo-silver-product.webp";
import type { CategoryIconKey } from "#/components/categories/category-icon";
import { FacebookIcon, InstagramIcon } from "#/components/ui/social-icons";
import { formatLocalizedDate } from "#/lib/i18n";
import { m } from "#/paraglide/messages.js";

export const LEGAL_LAST_UPDATED_ISO = "2026-11-20";
// TODO: Replace [x] with client-confirmed number of working days for methodology contestations
export const METHODOLOGY_REVIEW_SLA_DAYS = "[x]";
export const SUPPORT_EMAIL = "hello@pickitwell.ro";
export const INSTAGRAM_URL = "https://www.instagram.com/pickitwell";

export function getLegalLastUpdatedDate(): string {
	return formatLocalizedDate(LEGAL_LAST_UPDATED_ISO, {
		day: "numeric",
		month: "long",
		year: "numeric",
	});
}

export type InfoModalTopic = "raporteaza" | "contact";

export type LegalRoutePath =
	| "/metodologie"
	| "/disclaimer"
	| "/confidentialitate"
	| "/termeni"
	| "/cookies";

export function getHeaderLinks() {
	return [
		{
			href: "#cum-functioneaza",
			hash: "cum-functioneaza",
			label: m.landing_nav_how_it_works(),
		},
		{
			href: "#cum-alegem",
			hash: "cum-alegem",
			label: m.landing_nav_how_we_choose(),
		},
		{
			href: "#de-ce",
			hash: "de-ce",
			label: m.landing_nav_why(),
		},
	] as const;
}

export function getFooterExploreLinks() {
	return [
		{
			href: "#cum-functioneaza",
			hash: "cum-functioneaza",
			label: m.landing_nav_how_it_works(),
		},
		{
			href: "#cum-alegem",
			hash: "cum-alegem",
			label: m.landing_nav_how_we_choose(),
		},
		{
			href: "#de-ce",
			hash: "de-ce",
			label: m.landing_nav_why(),
		},
	] as const;
}

export const HERO_STORES = [
	"Carrefour",
	"Kaufland",
	"Mega Image",
	"Auchan",
] as const;

export interface HeroDemoProduct {
	id: string;
	brand: string;
	name: string;
	score: "gold" | "silver" | "bronze";
	additivesLabel: string;
	stores: readonly string[];
	categoryIconKey: CategoryIconKey;
	categoryLabel?: string;
	imageUrl?: string;
	ingredients?: string;
	updatedAt?: string;
	checkedDate?: string;
	submittedBy?: string;
	isFavorited?: boolean;
}

export interface HeroDemoCategory {
	iconKey: CategoryIconKey;
	label: string;
}

export function getHeroDemoData(): {
	featuredProduct: HeroDemoProduct;
	secondaryProducts: readonly HeroDemoProduct[];
	quickCategories: readonly HeroDemoCategory[];
} {
	return {
		featuredProduct: {
			id: "daucy-chickpeas",
			brand: "d'aucy",
			name: m.landing_hero_demo_gold_name(),
			score: "gold",
			additivesLabel: m.common_additives_marked_count({ count: 0 }),
			stores: HERO_STORES,
			categoryIconKey: "conserve-mancaruri-gata",
			categoryLabel: m.landing_cat_canned(),
			imageUrl: demoGoldProduct,
			ingredients: m.landing_hero_demo_gold_ingredients(),
			updatedAt: m.landing_hero_demo_gold_updated_at(),
			checkedDate: m.landing_hero_demo_gold_checked_date(),
			submittedBy: "PickItWell",
			isFavorited: true,
		},
		secondaryProducts: [
			{
				id: "maxims-butter-beans",
				brand: "Maxim's",
				name: m.landing_hero_demo_silver_name(),
				score: "silver",
				additivesLabel: m.landing_tier_example_silver_additives(),
				stores: ["Carrefour", "Lidl"],
				categoryIconKey: "conserve-mancaruri-gata",
				imageUrl: demoSilverProduct,
			},
			{
				id: "sultanel-ginger-mustard",
				brand: "Sultanel",
				name: m.landing_hero_demo_bronze_name(),
				score: "bronze",
				additivesLabel: m.landing_tier_example_bronze_additives(),
				stores: ["Kaufland", "Mega Image"],
				categoryIconKey: "sosuri-tartinabile",
				imageUrl: demoBronzeProduct,
			},
		],
		quickCategories: [
			{
				iconKey: "conserve-mancaruri-gata",
				label: m.landing_cat_canned(),
			},
			{
				iconKey: "lactate-alternative",
				label: m.landing_cat_dairy(),
			},
			{
				iconKey: "gustari-dulciuri",
				label: m.landing_cat_snacks(),
			},
			{
				iconKey: "sosuri-tartinabile",
				label: m.landing_cat_sauces(),
			},
		],
	};
}

// TODO: Add WhatsApp community link once URL is provided by client
export function getSocialLinks(): Array<{
	id: string;
	label: string;
	href: string;
	Icon: ComponentType<SVGProps<SVGSVGElement>>;
}> {
	return [
		{
			id: "instagram",
			label: m.landing_social_instagram(),
			href: INSTAGRAM_URL,
			Icon: InstagramIcon,
		},
		{
			id: "fb-group",
			label: m.landing_social_fb_group(),
			href: "https://www.facebook.com/groups/773704136519369",
			Icon: FacebookIcon,
		},
		{
			id: "fb-page",
			label: m.landing_social_fb_page(),
			href: "https://www.facebook.com/profile.php?id=61595898309388",
			Icon: FacebookIcon,
		},
	];
}

export interface InfoModalTopicConfig {
	id: InfoModalTopic;
	shortLabel: string;
	footerLabel: string;
	title: string;
	description: string;
}

export function getInfoModalTopics(): readonly InfoModalTopicConfig[] {
	return [
		{
			id: "raporteaza",
			shortLabel: m.landing_modal_report_label(),
			footerLabel: m.landing_modal_report_label(),
			title: m.landing_modal_report_title(),
			description: m.landing_modal_report_desc(),
		},
		{
			id: "contact",
			shortLabel: m.landing_modal_contact_label(),
			footerLabel: m.landing_modal_contact_label(),
			title: m.landing_modal_contact_title(),
			description: m.landing_modal_contact_desc(),
		},
	];
}

export function getInfoModalTopicMap(): Record<
	InfoModalTopic,
	InfoModalTopicConfig
> {
	const topics = getInfoModalTopics();
	return {
		raporteaza: topics[0],
		contact: topics[1],
	};
}

export type FooterLegalLink =
	| { kind: "modal"; topicId: InfoModalTopic; label: string }
	| { kind: "route"; to: LegalRoutePath; label: string };

export function getFooterLegalLinks(): readonly FooterLegalLink[] {
	return [
		{
			kind: "modal",
			topicId: "contact",
			label: m.landing_modal_contact_label(),
		},
		{
			kind: "modal",
			topicId: "raporteaza",
			label: m.landing_modal_report_label(),
		},
		{
			kind: "route",
			to: "/metodologie",
			label: m.landing_footer_how_we_select(),
		},
		{
			kind: "route",
			to: "/disclaimer",
			label: m.landing_footer_disclaimer(),
		},
		{
			kind: "route",
			to: "/confidentialitate",
			label: m.landing_modal_privacy_label(),
		},
		{
			kind: "route",
			to: "/termeni",
			label: m.landing_modal_terms_label(),
		},
		{
			kind: "route",
			to: "/cookies",
			label: m.landing_modal_cookies_label(),
		},
	];
}
