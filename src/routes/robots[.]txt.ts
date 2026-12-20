import { createFileRoute } from "@tanstack/react-router";
import { PRODUCTION_ORIGIN } from "#/lib/seo";

function normalizeHost(request: Request): string {
	const url = new URL(request.url);
	const forwardedHost = request.headers
		.get("x-forwarded-host")
		?.split(",")[0]
		?.trim();
	const rawHost = forwardedHost || request.headers.get("host") || url.host;
	return rawHost.toLowerCase().replace(/:\d+$/, "");
}

export const Route = createFileRoute("/robots.txt")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const host = normalizeHost(request);
				const isProductionDomain = host === "pickitwell.ro";

				const body = isProductionDomain
					? [
							"User-agent: *",
							"Allow: /",
							"Disallow: /app",
							"Disallow: /admin",
							"Disallow: /api",
							"",
							`Sitemap: ${PRODUCTION_ORIGIN}/sitemap.xml`,
							"",
						].join("\n")
					: ["User-agent: *", "Disallow: /", ""].join("\n");

				return new Response(body, {
					status: 200,
					headers: {
						"Content-Type": "text/plain; charset=utf-8",
						"Cache-Control": "public, max-age=3600",
						Vary: "Host, X-Forwarded-Host",
					},
				});
			},
		},
	},
});
