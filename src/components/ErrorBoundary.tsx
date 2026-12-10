import {
	type ErrorComponentProps,
	Link,
	useLocation,
	useRouter,
} from "@tanstack/react-router";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { BrandLogo } from "#/components/brand-logo";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "#/components/ui/empty";
import { usePwaInstall } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

function resolveHomeTarget(
	pathname: string,
	isStandalone: boolean,
): "/admin" | "/app" | "/" {
	if (pathname.startsWith("/admin")) {
		return "/admin";
	}
	if (isStandalone || pathname.startsWith("/app")) {
		return "/app";
	}
	return "/";
}

export function ErrorBoundary({ error, reset }: ErrorComponentProps) {
	const router = useRouter();
	const pathname = useLocation({ select: (loc) => loc.pathname });
	const { isStandalone } = usePwaInstall();
	const homeTarget = resolveHomeTarget(pathname, isStandalone);

	const devErrorMessage =
		error instanceof Error
			? error.message
			: typeof error === "string"
				? error
				: null;

	const handleRetry = () => {
		reset();
		router.invalidate();
	};

	return (
		<div className="min-h-dvh flex flex-col bg-[#FAF8F5] dark:bg-[#0E1612] text-[#1B3328] dark:text-[#EDF2EE]">
			<header className="relative overflow-hidden bg-[#1B4332] dark:bg-[#112A1F] text-[#FBF4E6] rounded-b-[1.75rem] md:rounded-b-[2.5rem] shadow-[0_12px_32px_rgba(27,67,50,0.16)] pt-8 pb-16 px-4">
				<div
					className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(251,244,230,0.12),transparent_58%)]"
					aria-hidden="true"
				/>
				<div className="relative z-10 flex justify-center">
					<Link
						to={homeTarget}
						className="inline-flex items-center justify-center rounded-2xl px-2 py-1 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FCE8C6]"
					>
						<BrandLogo surface="dark" size="lg" />
					</Link>
				</div>
			</header>

			<main className="relative z-10 flex-1 w-full flex flex-col items-center justify-start px-4 -mt-10 pb-12">
				<Card className="w-full max-w-md py-0 gap-0 rounded-3xl border-[#EAE4D7] dark:border-[#24362D] bg-white dark:bg-[#16221C] shadow-[0_12px_32px_rgba(27,67,50,0.08)]">
					<Empty className="py-10 px-6 sm:py-12 sm:px-8 md:py-12 md:px-8 gap-6">
						<EmptyHeader className="gap-2.5">
							<EmptyMedia
								variant="icon"
								className="size-18 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 [&_svg:not([class*='size-'])]:size-8 mb-1"
							>
								<AlertTriangle aria-hidden="true" />
							</EmptyMedia>

							<EmptyTitle className="display-title text-2xl sm:text-3xl font-bold tracking-tight text-[#1B4332] dark:text-[#FCE8C6]">
								<h1>{m.error_boundary_title()}</h1>
							</EmptyTitle>

							<EmptyDescription className="text-sm sm:text-[15px] text-[#5C665E] dark:text-[#9AA89E] leading-relaxed text-pretty">
								{m.error_boundary_description()}
							</EmptyDescription>

							{import.meta.env.DEV && devErrorMessage && (
								<pre className="mt-2 max-w-full overflow-x-auto rounded-xl border border-[#EAE4D7] dark:border-[#24362D] bg-[#FAF8F5] dark:bg-[#121D17] p-3 text-left text-xs text-[#5C665E] dark:text-[#9AA89E]">
									{devErrorMessage}
								</pre>
							)}
						</EmptyHeader>

						<EmptyContent>
							<div className="flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
								<Button
									type="button"
									variant="outline"
									onClick={handleRetry}
									className="h-auto min-h-11 px-5 py-2.5 rounded-full border-[#EAE4D7] dark:border-[#2B3D33] bg-[#FAF8F5] dark:bg-[#121D17] text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE] hover:bg-[#F3EFE6] dark:hover:bg-[#1E2E26] hover:text-[#1B3328] dark:hover:text-[#EDF2EE] shadow-none gap-2"
								>
									<RotateCcw className="size-4 shrink-0" aria-hidden="true" />
									<span>{m.error_boundary_retry()}</span>
								</Button>

								<Button
									asChild
									className="h-auto min-h-11 px-6 py-2.5 rounded-full bg-[#1B4332] hover:bg-[#245540] dark:bg-[#D8AB54] dark:hover:bg-[#E2BA68] text-[#FCE8C6] dark:text-[#112A1F] text-sm font-bold shadow-xs gap-2"
								>
									<Link to={homeTarget}>
										<Home className="size-4 shrink-0" aria-hidden="true" />
										<span>{m.error_boundary_home()}</span>
									</Link>
								</Button>
							</div>
						</EmptyContent>
					</Empty>
				</Card>
			</main>
		</div>
	);
}
