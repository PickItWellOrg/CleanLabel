import { Fragment } from "react";
import { splitTextWithHighlights } from "#/lib/additive-highlighting";
import { cn } from "#/lib/utils";

export function HighlightedIngredientsText({
	text,
	highlightedAdditives,
	className,
}: {
	text: string;
	highlightedAdditives?: string[] | null;
	className?: string;
}) {
	const segments = splitTextWithHighlights(text, highlightedAdditives ?? []);

	let charOffset = 0;
	const keyedSegments = segments.map((segment) => {
		const key = `${segment.highlighted ? "mark" : "text"}-${charOffset}`;
		charOffset += segment.text.length;
		return { ...segment, key };
	});

	return (
		<p className={cn("whitespace-pre-wrap", className)}>
			{keyedSegments.map((segment) =>
				segment.highlighted ? (
					<mark
						key={segment.key}
						className="inline box-decoration-clone rounded-md bg-warning/95 border border-warning-border/75 text-warning-foreground px-1 py-0.5 font-semibold"
					>
						{segment.text}
					</mark>
				) : (
					<Fragment key={segment.key}>{segment.text}</Fragment>
				),
			)}
		</p>
	);
}
