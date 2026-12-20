// import { TanStackDevtools } from "@tanstack/react-devtools";
import manropeLatinExtWoff2 from "@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2?url";
import manropeLatinWoff2 from "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url";
import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Scripts,
} from "@tanstack/react-router";
// import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { ErrorBoundary } from "#/components/ErrorBoundary";
import { NotFound } from "#/components/NotFound";
import { Toaster } from "#/components/ui/sonner";
import { PwaInstallProvider } from "#/lib/pwa-install";
import { getLocale } from "#/paraglide/runtime.js";
import { getMediaOriginFn } from "#/server/media-functions";
// import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
import TanstackQueryProvider from "../integrations/tanstack-query/root-provider";
import appCss from "../styles.css?url";

interface MyRouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
	loader: async () => ({
		mediaOrigin: await getMediaOriginFn(),
	}),
	shouldReload: false,
	head: ({ loaderData }) => {
		const mediaOrigin = loaderData?.mediaOrigin;
		return {
			meta: [
				{
					charSet: "utf-8",
				},
				{
					name: "viewport",
					content: "width=device-width, initial-scale=1, viewport-fit=cover",
				},
				{
					name: "theme-color",
					content: "#1B4332",
				},
				{
					name: "apple-mobile-web-app-title",
					content: "PickItWell",
				},
				{
					title: "PickItWell",
				},
			],
			links: [
				...(mediaOrigin
					? [
							{
								rel: "preconnect",
								href: mediaOrigin,
							},
							{
								rel: "dns-prefetch",
								href: mediaOrigin,
							},
						]
					: []),
				{
					rel: "preload",
					href: manropeLatinWoff2,
					as: "font",
					type: "font/woff2",
					crossOrigin: "anonymous",
				},
				...(getLocale() === "ro"
					? [
							{
								rel: "preload",
								href: manropeLatinExtWoff2,
								as: "font",
								type: "font/woff2",
								crossOrigin: "anonymous" as const,
							},
						]
					: []),
				{
					rel: "stylesheet",
					href: appCss,
				},
				{
					rel: "icon",
					href: "/favicon.ico",
				},
				{
					rel: "apple-touch-icon",
					sizes: "180x180",
					href: "/apple-touch-icon.png",
				},
				{
					rel: "manifest",
					href: "/manifest.json",
				},
			],
			scripts: [
				{
					children:
						"(function(){if(window.__pwaEarly)return;var s={prompt:null,installed:false};window.__pwaEarly=s;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();s.prompt=e;});window.addEventListener('appinstalled',function(){s.prompt=null;s.installed=true;});})();",
				},
			],
		};
	},
	shellComponent: RootDocument,
	errorComponent: ErrorBoundary,
	notFoundComponent: () => <NotFound />,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	const { queryClient } = Route.useRouteContext();
	return (
		<html lang={getLocale()}>
			<head>
				<HeadContent />
			</head>
			<body>
				<TanstackQueryProvider queryClient={queryClient}>
					<PwaInstallProvider>{children}</PwaInstallProvider>
				</TanstackQueryProvider>
				<Toaster />
				{/* <TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
						TanStackQueryDevtools,
					]}
				/> */}
				<Scripts />
			</body>
		</html>
	);
}
