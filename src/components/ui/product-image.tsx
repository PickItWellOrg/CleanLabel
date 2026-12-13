import { useCallback, useEffect, useRef, useState } from "react";
import {
	decodeThumbhashToDataUrl,
	getProductImageSrcSet,
	getProductImageVariantUrl,
	type ProductImageVariant,
} from "#/lib/product-image";
import { cn } from "#/lib/utils";

const MAX_LOADED_SRC_CACHE_ENTRIES = 500;
const REVEAL_FALLBACK_TIMEOUT_MS = 550;
const loadedImageSrcCache = new Set<string>();

function markImageSrcLoaded(src: string) {
	if (typeof window === "undefined") return;
	if (loadedImageSrcCache.has(src)) return;
	if (loadedImageSrcCache.size >= MAX_LOADED_SRC_CACHE_ENTRIES) {
		const oldest = loadedImageSrcCache.keys().next().value;
		if (oldest !== undefined) {
			loadedImageSrcCache.delete(oldest);
		}
	}
	loadedImageSrcCache.add(src);
}

export interface ProductImageProps {
	src: string | null | undefined;
	thumbhash?: string | null;
	alt: string;
	variant?: ProductImageVariant;
	responsive?: boolean;
	sizes?: string;
	fit?: "cover" | "contain";
	priority?: "high" | "normal";
	loading?: "eager" | "lazy";
	width?: number;
	height?: number;
	className?: string;
	imgClassName?: string;
	fallback?: React.ReactNode;
}

export function ProductImage({
	src,
	thumbhash,
	alt,
	variant = "thumb",
	responsive = false,
	sizes,
	fit = "cover",
	priority = "normal",
	loading = "lazy",
	width,
	height,
	className,
	imgClassName,
	fallback = null,
}: ProductImageProps) {
	const resolvedSrc = src ? getProductImageVariantUrl(src, variant) : null;
	const srcSet =
		src && responsive
			? getProductImageSrcSet(src, ["thumb", "display"])
			: undefined;
	const thumbhashDataUrl = decodeThumbhashToDataUrl(thumbhash);

	const imgRef = useRef<HTMLImageElement>(null);
	const revealGenerationRef = useRef(0);
	const rafIdsRef = useRef<{ first: number | null; second: number | null }>({
		first: null,
		second: null,
	});
	const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const [status, setStatus] = useState<{
		src: string | null;
		loaded: boolean;
		instant: boolean;
		revealed: boolean;
		error: boolean;
	}>(() => {
		const isClientCached =
			typeof window !== "undefined" &&
			Boolean(resolvedSrc && loadedImageSrcCache.has(resolvedSrc));
		return {
			src: resolvedSrc,
			loaded: isClientCached,
			instant: isClientCached,
			revealed: isClientCached,
			error: false,
		};
	});

	const isClientCached =
		typeof window !== "undefined" &&
		Boolean(resolvedSrc && loadedImageSrcCache.has(resolvedSrc));
	const isCurrent = status.src === resolvedSrc;
	const isLoaded = isCurrent ? status.loaded : isClientCached;
	const isInstant = isCurrent ? status.instant : isClientCached;
	const isRevealed = isCurrent ? status.revealed : isClientCached;
	const hasError = isCurrent ? status.error : false;

	const cancelPendingReveal = useCallback(() => {
		revealGenerationRef.current += 1;
		if (rafIdsRef.current.first !== null) {
			cancelAnimationFrame(rafIdsRef.current.first);
			rafIdsRef.current.first = null;
		}
		if (rafIdsRef.current.second !== null) {
			cancelAnimationFrame(rafIdsRef.current.second);
			rafIdsRef.current.second = null;
		}
		if (fallbackTimerRef.current !== null) {
			clearTimeout(fallbackTimerRef.current);
			fallbackTimerRef.current = null;
		}
	}, []);

	const scheduleSmoothReveal = useCallback(
		(img: HTMLImageElement, targetSrc: string) => {
			cancelPendingReveal();
			const generation = revealGenerationRef.current;

			const decodePromise =
				typeof img.decode === "function"
					? img.decode().catch(() => undefined)
					: Promise.resolve();

			void decodePromise.then(() => {
				if (revealGenerationRef.current !== generation) return;
				rafIdsRef.current.first = requestAnimationFrame(() => {
					rafIdsRef.current.first = null;
					if (revealGenerationRef.current !== generation) return;
					rafIdsRef.current.second = requestAnimationFrame(() => {
						rafIdsRef.current.second = null;
						if (revealGenerationRef.current !== generation) return;
						markImageSrcLoaded(targetSrc);
						setStatus({
							src: targetSrc,
							loaded: true,
							instant: false,
							revealed: false,
							error: false,
						});
						fallbackTimerRef.current = setTimeout(() => {
							fallbackTimerRef.current = null;
							if (revealGenerationRef.current !== generation) return;
							setStatus((prev) =>
								prev.src === targetSrc && prev.loaded
									? { ...prev, revealed: true }
									: prev,
							);
						}, REVEAL_FALLBACK_TIMEOUT_MS);
					});
				});
			});
		},
		[cancelPendingReveal],
	);

	useEffect(() => {
		const img = imgRef.current;
		if (!img || !resolvedSrc) {
			return () => {
				cancelPendingReveal();
			};
		}

		if (img.complete) {
			if (img.naturalWidth > 0) {
				if (loadedImageSrcCache.has(resolvedSrc)) {
					setStatus({
						src: resolvedSrc,
						loaded: true,
						instant: true,
						revealed: true,
						error: false,
					});
				} else {
					scheduleSmoothReveal(img, resolvedSrc);
				}
			} else {
				setStatus({
					src: resolvedSrc,
					loaded: false,
					instant: true,
					revealed: false,
					error: true,
				});
			}
		}

		return () => {
			cancelPendingReveal();
		};
	}, [resolvedSrc, cancelPendingReveal, scheduleSmoothReveal]);

	if (!resolvedSrc || hasError) {
		return <>{fallback}</>;
	}

	const isContain = fit === "contain";
	const fitClass = isContain ? "object-contain" : "object-cover";
	const effectiveLoading = priority === "high" ? "eager" : loading;
	const showThumbhash = Boolean(thumbhashDataUrl && !isRevealed);

	const markRevealed = () => {
		if (!isLoaded || isRevealed) return;
		if (fallbackTimerRef.current !== null) {
			clearTimeout(fallbackTimerRef.current);
			fallbackTimerRef.current = null;
		}
		setStatus((prev) =>
			prev.src === resolvedSrc && prev.loaded
				? { ...prev, revealed: true }
				: prev,
		);
	};

	return (
		<div className={cn("relative overflow-hidden", className)}>
			{showThumbhash && thumbhashDataUrl && (
				<img
					src={thumbhashDataUrl}
					alt=""
					aria-hidden="true"
					onTransitionEnd={(e) => {
						if (!isContain || e.propertyName !== "opacity") return;
						markRevealed();
					}}
					className={cn(
						"pointer-events-none select-none absolute inset-0 h-full w-full object-cover",
						isContain
							? cn(
									"scale-110 blur-md",
									isLoaded ? "opacity-0" : "opacity-85",
									!isInstant &&
										"transition-opacity duration-400 delay-75 ease-out motion-reduce:transition-none",
								)
							: "opacity-100",
					)}
				/>
			)}
			<img
				ref={imgRef}
				src={resolvedSrc}
				srcSet={srcSet}
				sizes={srcSet ? sizes : undefined}
				alt={alt}
				width={width}
				height={height}
				loading={effectiveLoading}
				decoding={priority === "high" ? undefined : "async"}
				fetchPriority={priority === "high" ? "high" : undefined}
				onLoad={(e) => {
					if (isLoaded) return;
					if (loadedImageSrcCache.has(resolvedSrc)) {
						setStatus({
							src: resolvedSrc,
							loaded: true,
							instant: true,
							revealed: true,
							error: false,
						});
						return;
					}
					scheduleSmoothReveal(e.currentTarget, resolvedSrc);
				}}
				onTransitionEnd={(e) => {
					if (isContain || e.propertyName !== "opacity") return;
					markRevealed();
				}}
				onError={() => {
					cancelPendingReveal();
					setStatus({
						src: resolvedSrc,
						loaded: false,
						instant: false,
						revealed: false,
						error: true,
					});
				}}
				className={cn(
					"relative h-full w-full",
					fitClass,
					isLoaded ? "opacity-100" : "opacity-0",
					!isInstant &&
						"transition-opacity duration-400 ease-out motion-reduce:transition-none",
					imgClassName,
				)}
			/>
		</div>
	);
}
