import { createFileRoute } from "@tanstack/react-router";
import { LEGAL_LAST_UPDATED_ISO } from "#/components/landing/landing-data";
import { getCanonicalUrl } from "#/lib/seo";

const PUBLIC_SITEMAP_ROUTES = [
	{
		pathname: "/",
		changefreq: "weekly",
		priority: "1.0",
		lastmod: "2026-12-09",
	},
	{
		pathname: "/metodologie",
		changefreq: "monthly",
		priority: "0.8",
		lastmod: LEGAL_LAST_UPDATED_ISO,
	},
	{
		pathname: "/disclaimer",
		changefreq: "monthly",
		priority: "0.6",
		lastmod: LEGAL_LAST_UPDATED_ISO,
	},
	{
		pathname: "/confidentialitate",
		changefreq: "monthly",
		priority: "0.5",
		lastmod: "2026-12-09",
	},
	{
		pathname: "/termeni",
		changefreq: "monthly",
		priority: "0.5",
		lastmod: "2026-12-09",
	},
	{
		pathname: "/cookies",
		changefreq: "monthly",
		priority: "0.5",
		lastmod: "2026-12-09",
	},
] as const;

export const Route = createFileRoute("/sitemap.xml")({
	server: {
		handlers: {
			GET: async () => {
				const urls = PUBLIC_SITEMAP_ROUTES.map(
					(entry) => `  <url>
    <loc>${getCanonicalUrl(entry.pathname)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`,
				).join("\n");

				const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

				return new Response(xml, {
					status: 200,
					headers: {
						"Content-Type": "application/xml; charset=utf-8",
						"Cache-Control": "public, max-age=3600",
					},
				});
			},
		},
	},
});
