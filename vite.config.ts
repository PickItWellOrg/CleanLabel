import { paraglideVitePlugin } from "@inlang/paraglide-js";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	environments: {
		client: {
			build: {
				rolldownOptions: {
					output: {
						codeSplitting: {
							groups: [
								{
									name: "i18n-shared",
									test: /[\\/]paraglide[\\/]/,
									minShareCount: 2,
									priority: 20,
								},
								{
									name: "icons-shared",
									test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
									minShareCount: 2,
									priority: 15,
								},
							],
						},
					},
				},
			},
		},
	},
	plugins: [
		paraglideVitePlugin({
			project: "./project.inlang",
			outdir: "./src/paraglide",
			strategy: ["cookie", "preferredLanguage", "baseLocale"],
			cookieName: "PARAGLIDE_LOCALE",
			cookieMaxAge: 60 * 60 * 24 * 365,
			cookieSameSite: "lax",
			emitTsDeclarations: true,
		}),
		devtools(),
		tanstackStart(),
		nitro({
			compressPublicAssets: true,
			routeRules: {
				"/favicon.ico": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/apple-touch-icon.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/logo-192x192.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/logo-512x512.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/logo-maskable-192x192.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/logo-maskable-512x512.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/pickitwell-logo.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/og-image.png": {
					headers: {
						"Cache-Control":
							"public, max-age=86400, stale-while-revalidate=604800",
					},
				},
				"/manifest.json": {
					headers: {
						"Cache-Control":
							"public, max-age=3600, stale-while-revalidate=86400",
					},
				},
			},
		}),
		tailwindcss(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

export default config;
