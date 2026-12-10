import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Home, SearchX } from "lucide-react";
import { BrandLogo } from "#/components/brand-logo";
import { Badge } from "#/components/ui/badge";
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

export function NotFound({
	children,
	embedded = false,
}: {
	children?: React.ReactNode;
	embedded?: boolean;
}) {
	const router = useRouter();
	const pathname = useLocation({ select: (loc) => loc.pathname });
	const { isStandalone } = usePwaInstall();
	const homeTarget = resolveHomeTarget(pathname, isStandalone);

	const card = (
		<Card className="w-full max-w-md py-0 gap-0 rounded-3xl border-[#EAE4D7] dark:border-[#24362D] bg-white dark:bg-[#16221C] shadow-[0_12px_32px_rgba(27,67,50,0.08)]">
			<Empty className="py-10 px-6 sm:py-12 sm:px-8 md:py-12 md:px-8 gap-6">
				<EmptyHeader className="gap-2.5">
					<EmptyMedia
						variant="icon"
						className="size-18 rounded-full bg-[#E3EDE7] dark:bg-[#1E3A2C] border border-[#C8DBD0] dark:border-[#2E5440] text-[#1B4332] dark:text-[#CBE3D4] [&_svg:not([class*='size-'])]:size-8 mb-1"
					>
						<SearchX aria-hidden="true" />
					</EmptyMedia>

					<Badge
						variant="outline"
						className="rounded-full bg-[#FBF4E6] dark:bg-amber-950/50 border-[#D4AF6A]/45 px-3 py-0.5 text-xs font-extrabold tabular-nums text-[#A67C37] dark:text-[#D4AF6A]"
					>
						404
					</Badge>

					<EmptyTitle className="display-title text-2xl sm:text-3xl font-bold tracking-tight text-[#1B4332] dark:text-[#FCE8C6]">
						<h1>{m.not_found_title()}</h1>
					</EmptyTitle>

					<EmptyDescription className="text-sm sm:text-[15px] text-[#5C665E] dark:text-[#9AA89E] leading-relaxed text-pretty">
						{children || m.not_found_description()}
					</EmptyDescription>
				</EmptyHeader>

				<EmptyContent>
					<div className="flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
						<Button
							type="button"
							variant="outline"
							onClick={() => router.history.back()}
							className="h-auto min-h-11 px-5 py-2.5 rounded-full border-[#EAE4D7] dark:border-[#2B3D33] bg-[#FAF8F5] dark:bg-[#121D17] text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE] hover:bg-[#F3EFE6] dark:hover:bg-[#1E2E26] hover:text-[#1B3328] dark:hover:text-[#EDF2EE] shadow-none gap-2"
						>
							<ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
							<span>{m.not_found_go_back()}</span>
						</Button>

						<Button
							asChild
							className="h-auto min-h-11 px-6 py-2.5 rounded-full bg-[#1B4332] hover:bg-[#245540] dark:bg-[#D8AB54] dark:hover:bg-[#E2BA68] text-[#FCE8C6] dark:text-[#112A1F] text-sm font-bold shadow-xs gap-2"
						>
							<Link to={homeTarget}>
								<Home className="size-4 shrink-0" aria-hidden="true" />
								<span>{m.not_found_back_home()}</span>
							</Link>
						</Button>
					</div>
				</EmptyContent>
			</Empty>
		</Card>
	);

	if (embedded) {
		return (
			<div className="min-h-[65vh] w-full flex items-center justify-center px-4 py-12">
				{card}
			</div>
		);
	}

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
				{card}
			</main>
		</div>
	);
}
