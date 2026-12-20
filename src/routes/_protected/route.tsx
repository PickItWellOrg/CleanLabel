import {
	createFileRoute,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import {
	detectClientPlatform,
	getAnalyticsCalendarDate,
} from "#/lib/analytics-client";
import { hasLocaleCookie, isAppLocale } from "#/lib/i18n";
import { usePwaInstall } from "#/lib/pwa-install";
import { buildSeoHead } from "#/lib/seo";
import { getLocale, setLocale } from "#/paraglide/runtime.js";
import { sessionQueryOptions } from "#/queries/auth-queries";
import { recordClientPresence } from "#/server/analytics-functions";
import { updatePreferredLocale } from "#/server/locale-functions";

export const Route = createFileRoute("/_protected")({
	// Example of optimizing the beforeLoad with React Query
	beforeLoad: async ({ location, context }) => {
		// This will fetch from network once, and use cache for subsequent rapid calls
		const session = await context.queryClient.query(sessionQueryOptions());

		if (!session) {
			throw redirect({
				to: "/login",
				search: { redirect: location.href },
				replace: true,
			});
		}

		return { session };
	},
	head: () =>
		buildSeoHead({
			title: "PickItWell",
			noindex: true,
		}),

	component: RouteComponent,
});

function RouteComponent() {
	const { session } = Route.useRouteContext();
	const pathname = useLocation({ select: (loc) => loc.pathname });
	const { isStandalone, isInstalled } = usePwaInstall();
	const hasBackfilledRef = useRef(false);
	const activeUserIdRef = useRef(session.user.id);
	const inFlightPresenceKeyRef = useRef<string | null>(null);
	const recordedPresenceRef = useRef<{
		userId: string;
		date: string;
		isStandalone: boolean;
		isInstalled: boolean;
	} | null>(null);

	useEffect(() => {
		activeUserIdRef.current = session.user.id;
	}, [session.user.id]);

	const syncPresence = useCallback(() => {
		if (session.user.role !== "client") {
			return;
		}
		if (
			typeof document !== "undefined" &&
			document.visibilityState === "hidden"
		) {
			return;
		}

		const userId = session.user.id;
		const today = getAnalyticsCalendarDate();
		const prev = recordedPresenceRef.current;
		const isSameUserAndDay = prev?.userId === userId && prev.date === today;

		const shouldRecord =
			!isSameUserAndDay ||
			(!prev.isStandalone && isStandalone) ||
			(!prev.isInstalled && isInstalled);

		if (!shouldRecord) {
			return;
		}

		const requestKey = `${userId}|${today}|${isStandalone}|${isInstalled}`;
		if (inFlightPresenceKeyRef.current === requestKey) {
			return;
		}

		inFlightPresenceKeyRef.current = requestKey;

		recordClientPresence({
			data: {
				isStandalone,
				isInstalled,
				platform: detectClientPlatform(),
			},
		})
			.then((result) => {
				if (!result?.recorded || activeUserIdRef.current !== userId) {
					return;
				}
				const latest = recordedPresenceRef.current;
				const isSameLatest = latest?.userId === userId && latest.date === today;
				recordedPresenceRef.current = {
					userId,
					date: today,
					isStandalone:
						(isSameLatest ? latest.isStandalone : false) || isStandalone,
					isInstalled:
						(isSameLatest ? latest.isInstalled : false) || isInstalled,
				};
			})
			.catch(() => {})
			.finally(() => {
				if (inFlightPresenceKeyRef.current === requestKey) {
					inFlightPresenceKeyRef.current = null;
				}
			});
	}, [session.user.id, session.user.role, isStandalone, isInstalled]);

	useEffect(() => {
		void pathname;
		if (typeof window === "undefined") return;
		if (typeof window.requestIdleCallback === "function") {
			const id = window.requestIdleCallback(() => syncPresence(), {
				timeout: 2500,
			});
			return () => window.cancelIdleCallback(id);
		}
		const timer = setTimeout(syncPresence, 1000);
		return () => clearTimeout(timer);
	}, [pathname, syncPresence]);

	useEffect(() => {
		if (typeof window === "undefined" || typeof document === "undefined") {
			return;
		}

		const handleVisibilityChange = () => {
			if (document.visibilityState === "visible") {
				syncPresence();
			}
		};

		document.addEventListener("visibilitychange", handleVisibilityChange);
		window.addEventListener("pageshow", syncPresence);
		window.addEventListener("online", syncPresence);

		return () => {
			document.removeEventListener("visibilitychange", handleVisibilityChange);
			window.removeEventListener("pageshow", syncPresence);
			window.removeEventListener("online", syncPresence);
		};
	}, [syncPresence]);

	useEffect(() => {
		const userRecord = session.user as { preferredLocale?: string | null };
		const dbLocale = isAppLocale(userRecord.preferredLocale)
			? userRecord.preferredLocale
			: null;
		const currentLocale = getLocale();

		if (dbLocale && dbLocale !== currentLocale) {
			setLocale(dbLocale);
			return;
		}

		if (
			!dbLocale &&
			!hasBackfilledRef.current &&
			hasLocaleCookie() &&
			isAppLocale(currentLocale)
		) {
			hasBackfilledRef.current = true;
			updatePreferredLocale({ data: { locale: currentLocale } }).catch(
				() => {},
			);
		}
	}, [session.user]);

	return <Outlet />;
}
