import { RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "#/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import {
	decodeThumbhashToDataUrl,
	getProductImageVariantUrl,
} from "#/lib/product-image";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";

export type ImageSide = "front" | "back";

export function ProductImageLightbox({
	open,
	onClose,
	productName,
	imageFrontUrl,
	imageFrontThumbhash,
	imageBackUrl,
	imageBackThumbhash,
	activeSide,
	onSelectSide,
}: {
	open: boolean;
	onClose: () => void;
	productName: string;
	imageFrontUrl: string | null | undefined;
	imageFrontThumbhash?: string | null;
	imageBackUrl: string | null | undefined;
	imageBackThumbhash?: string | null;
	activeSide: ImageSide;
	onSelectSide: (side: ImageSide) => void;
}) {
	const hasFront = Boolean(imageFrontUrl);
	const hasBack = Boolean(imageBackUrl);
	const hasBoth = hasFront && hasBack;
	const resolvedSide: ImageSide =
		activeSide === "back" && hasBack ? "back" : hasFront ? "front" : "back";
	const activeUrl = resolvedSide === "front" ? imageFrontUrl : imageBackUrl;
	const activeThumbhash =
		resolvedSide === "front" ? imageFrontThumbhash : imageBackThumbhash;
	const fullUrl = activeUrl
		? getProductImageVariantUrl(activeUrl, "full")
		: null;
	const displayUrl = activeUrl
		? getProductImageVariantUrl(activeUrl, "display")
		: null;
	const isCanonicalDifferent = Boolean(
		fullUrl && displayUrl && fullUrl !== displayUrl,
	);
	const thumbhashDataUrl = !isCanonicalDifferent
		? decodeThumbhashToDataUrl(activeThumbhash)
		: null;
	const backdropUrl = isCanonicalDifferent ? displayUrl : thumbhashDataUrl;
	const isThumbhashBackdrop = Boolean(
		backdropUrl && backdropUrl === thumbhashDataUrl,
	);

	const fullImgRef = useRef<HTMLImageElement>(null);
	const [loadedFullUrl, setLoadedFullUrl] = useState<string | null>(null);
	const isFullLoaded = Boolean(fullUrl && loadedFullUrl === fullUrl);

	useEffect(() => {
		if (!open || !fullUrl) return;
		const img = fullImgRef.current;
		if (img?.complete && img.naturalWidth > 0) {
			setLoadedFullUrl(fullUrl);
		}
	}, [open, fullUrl]);

	const altText =
		resolvedSide === "front"
			? m.product_photo_front_alt({ name: productName })
			: m.product_photo_back_alt({ name: productName });

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) onClose();
			}}
		>
			<DialogContent
				showCloseButton={false}
				className="flex flex-col gap-0 p-0 w-[calc(100%-1.5rem)] max-w-3xl sm:max-w-3xl max-h-[90dvh] rounded-3xl border border-border bg-background text-foreground shadow-2xl overflow-hidden"
			>
				<div className="px-4 py-3 sm:px-5 border-b border-border bg-card flex items-center justify-between gap-3 shrink-0">
					<div className="min-w-0">
						<DialogTitle className="text-sm sm:text-base font-bold text-foreground truncate leading-snug">
							{productName}
						</DialogTitle>
						<DialogDescription className="text-[11px] font-medium text-muted-foreground">
							{resolvedSide === "front"
								? m.product_lightbox_front_subtitle()
								: m.product_lightbox_back_subtitle()}
						</DialogDescription>
					</div>

					<div className="flex items-center gap-2 shrink-0">
						{hasBoth && (
							<Tabs
								value={resolvedSide}
								onValueChange={(value) => onSelectSide(value as ImageSide)}
								className="gap-0"
							>
								<TabsList className="bg-secondary p-1 rounded-full h-auto gap-0.5 border border-border">
									<TabsTrigger
										value="front"
										className="px-3 py-1 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-2xs"
									>
										{m.product_lightbox_front_tab()}
									</TabsTrigger>
									<TabsTrigger
										value="back"
										className="px-3 py-1 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-2xs"
									>
										{m.product_lightbox_back_tab()}
									</TabsTrigger>
								</TabsList>
							</Tabs>
						)}

						<DialogClose asChild>
							<Button
								type="button"
								variant="outline"
								size="icon"
								aria-label={m.product_lightbox_close()}
								className="size-9 rounded-full bg-background border-border text-muted-foreground hover:text-foreground hover:border-ring hover:bg-background shrink-0"
							>
								<X className="size-4" aria-hidden="true" />
							</Button>
						</DialogClose>
					</div>
				</div>

				<div className="relative flex-1 min-h-[55dvh] sm:min-h-[65dvh] bg-secondary flex items-center justify-center overflow-hidden">
					{fullUrl && (
						<TransformWrapper
							key={resolvedSide}
							initialScale={1}
							minScale={1}
							maxScale={5}
							centerOnInit
							doubleClick={{ mode: "toggle" }}
						>
							{({ zoomIn, zoomOut, resetTransform }) => (
								<>
									<TransformComponent
										wrapperStyle={{ width: "100%", height: "100%" }}
										contentStyle={{
											width: "100%",
											height: "100%",
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
										}}
									>
										<div className="relative flex items-center justify-center">
											{!isFullLoaded && backdropUrl && (
												<img
													src={backdropUrl}
													alt={altText}
													className={cn(
														"max-h-[66dvh] max-w-full object-contain select-none p-3 sm:p-6",
														isThumbhashBackdrop ? "w-72 sm:w-96" : "w-auto",
													)}
												/>
											)}
											<img
												ref={fullImgRef}
												src={fullUrl}
												alt={altText}
												onLoad={() => setLoadedFullUrl(fullUrl)}
												className={cn(
													"max-h-[66dvh] max-w-full w-auto object-contain select-none p-3 sm:p-6",
													!isFullLoaded &&
														backdropUrl &&
														"absolute inset-0 m-auto opacity-0 pointer-events-none",
												)}
											/>
										</div>
									</TransformComponent>

									<div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 rounded-full bg-card/95 backdrop-blur-md border border-border px-2 py-1.5 shadow-lg">
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											onClick={() => zoomOut()}
											aria-label={m.product_lightbox_zoom_out()}
											className="size-8 rounded-full text-foreground hover:bg-secondary"
										>
											<ZoomOut className="size-4" aria-hidden="true" />
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="sm"
											onClick={() => resetTransform()}
											aria-label={m.product_lightbox_zoom_reset()}
											className="h-8 gap-1 px-2.5 rounded-full text-xs font-semibold text-foreground hover:bg-secondary"
										>
											<RotateCcw className="size-3.5" aria-hidden="true" />
											<span>{m.product_lightbox_zoom_reset()}</span>
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											onClick={() => zoomIn()}
											aria-label={m.product_lightbox_zoom_in()}
											className="size-8 rounded-full text-foreground hover:bg-secondary"
										>
											<ZoomIn className="size-4" aria-hidden="true" />
										</Button>
									</div>
								</>
							)}
						</TransformWrapper>
					)}
				</div>

				<div className="px-4 py-2.5 border-t border-border bg-card text-[11px] font-medium text-muted-foreground text-center shrink-0">
					{m.product_lightbox_help()}
				</div>
			</DialogContent>
		</Dialog>
	);
}
