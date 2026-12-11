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
		<Card className="w-full max-w-md py-0 gap-0 rounded-3xl border-border bg-card shadow-card-hover">
			<Empty className="py-10 px-6 sm:py-12 sm:px-8 md:py-12 md:px-8 gap-6">
				<EmptyHeader className="gap-2.5">
					<EmptyMedia
						variant="icon"
						className="size-18 rounded-full bg-accent border border-primary/20 text-accent-foreground [&_svg:not([class*='size-'])]:size-8 mb-1"
					>
						<SearchX aria-hidden="true" />
					</EmptyMedia>

					<Badge
						variant="outline"
						className="rounded-full bg-brand-cream border-brand-ochre/45 px-3 py-0.5 text-xs font-extrabold tabular-nums text-brand-ochre"
					>
						404
					</Badge>

					<EmptyTitle className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
						<h1>{m.not_found_title()}</h1>
					</EmptyTitle>

					<EmptyDescription className="text-sm sm:text-[15px] text-muted-foreground leading-relaxed text-pretty">
						{children || m.not_found_description()}
					</EmptyDescription>
				</EmptyHeader>

				<EmptyContent>
					<div className="flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
						<Button
							type="button"
							variant="outline"
							onClick={() => router.history.back()}
							className="h-auto min-h-11 px-5 py-2.5 rounded-full border-border bg-background text-sm font-bold text-foreground hover:bg-secondary hover:text-foreground shadow-none gap-2"
						>
							<ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
							<span>{m.not_found_go_back()}</span>
						</Button>

						<Button
							asChild
							className="h-auto min-h-11 px-6 py-2.5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-xs gap-2"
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
		<div className="min-h-dvh flex flex-col bg-background text-foreground">
			<header className="relative overflow-hidden bg-brand-forest text-brand-forest-foreground rounded-b-[1.75rem] md:rounded-b-[2.5rem] shadow-hero pt-8 pb-16 px-4">
				<div
					className="pointer-events-none absolute inset-0 bg-hero-glow"
					aria-hidden="true"
				/>
				<div className="relative z-10 flex justify-center">
					<Link
						to={homeTarget}
						className="inline-flex items-center justify-center rounded-2xl px-2 py-1 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-forest-foreground"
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
