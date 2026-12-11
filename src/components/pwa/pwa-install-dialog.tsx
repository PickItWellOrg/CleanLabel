import {
	Compass,
	MoreVertical,
	PlusSquare,
	Share,
	Smartphone,
} from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import type { PwaInstallMode } from "#/lib/pwa-install";
import { m } from "#/paraglide/messages.js";

interface GuideStep {
	text: string;
	Icon: typeof Share;
}

function getGuideContent(mode: PwaInstallMode): {
	description: string;
	steps: readonly GuideStep[];
} | null {
	switch (mode) {
		case "guide-ios-safari":
			return {
				description: m.pwa_guide_ios_safari_desc(),
				steps: [
					{ text: m.pwa_guide_ios_safari_step1(), Icon: Share },
					{ text: m.pwa_guide_ios_safari_step2(), Icon: PlusSquare },
					{ text: m.pwa_guide_ios_safari_step3(), Icon: Smartphone },
				],
			};
		case "guide-ios-browser":
			return {
				description: m.pwa_guide_ios_browser_desc(),
				steps: [
					{ text: m.pwa_guide_ios_browser_step1(), Icon: Share },
					{ text: m.pwa_guide_ios_browser_step2(), Icon: PlusSquare },
					{ text: m.pwa_guide_ios_browser_step3(), Icon: Smartphone },
				],
			};
		case "guide-in-app-ios":
			return {
				description: m.pwa_guide_in_app_ios_desc(),
				steps: [
					{ text: m.pwa_guide_in_app_ios_step1(), Icon: Compass },
					{ text: m.pwa_guide_in_app_ios_step2(), Icon: Share },
					{ text: m.pwa_guide_in_app_ios_step3(), Icon: PlusSquare },
				],
			};
		case "guide-in-app-android":
			return {
				description: m.pwa_guide_in_app_android_desc(),
				steps: [
					{ text: m.pwa_guide_in_app_android_step1(), Icon: MoreVertical },
					{ text: m.pwa_guide_in_app_android_step2(), Icon: Smartphone },
				],
			};
		default:
			return null;
	}
}

/**
 * Guided installation dialog for browsers without programmatic install prompts
 * (iOS Safari, iOS third-party browsers, and social in-app webviews).
 */
export function PwaInstallDialog({
	open,
	onOpenChange,
	mode,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	mode: PwaInstallMode;
}) {
	const content = getGuideContent(mode);
	if (!content) {
		return null;
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="rounded-3xl bg-popover border border-border text-popover-foreground sm:max-w-md p-6">
				<DialogHeader className="text-left space-y-2">
					<div className="w-11 h-11 rounded-2xl bg-accent border border-primary/20 text-accent-foreground flex items-center justify-center">
						<Smartphone className="w-5 h-5" aria-hidden="true" />
					</div>
					<DialogTitle className="text-lg font-extrabold tracking-tight text-foreground">
						{m.pwa_guide_title()}
					</DialogTitle>
					<DialogDescription className="text-sm text-foreground/80 leading-relaxed text-pretty">
						{content.description}
					</DialogDescription>
				</DialogHeader>

				<ol className="space-y-3 py-1">
					{content.steps.map((step, index) => {
						const StepIcon = step.Icon;
						return (
							<li
								key={step.text}
								className="flex items-start gap-3 rounded-2xl bg-background border border-border p-3.5"
							>
								<span
									aria-hidden="true"
									className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0 mt-0.5"
								>
									{index + 1}
								</span>
								<p className="flex-1 text-sm font-medium text-foreground leading-snug text-pretty">
									{step.text}
								</p>
								<StepIcon
									className="w-4 h-4 text-brand-link shrink-0 mt-0.5"
									aria-hidden="true"
								/>
							</li>
						);
					})}
				</ol>

				<DialogFooter className="pt-1">
					<Button
						type="button"
						onClick={() => onOpenChange(false)}
						className="w-full sm:w-auto h-auto min-h-10 px-5 py-2.5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold cursor-pointer"
					>
						{m.pwa_guide_close()}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
