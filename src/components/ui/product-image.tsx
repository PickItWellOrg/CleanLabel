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
const viewportCallbacks = new WeakMap<Element, () => void>();
let sharedViewportObserver: IntersectionObserver | null = null;

function getSharedViewportObserver(): IntersectionObserver | null {
	if (
		typeof window === "undefined" ||
		typeof IntersectionObserver === "undefined"
	) {
		return null;
	}
	if (!sharedViewportObserver) {
		sharedViewportObserver = new IntersectionObserver(
			(entries, observer) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					observer.unobserve(entry.target);
					const callback = viewportCallbacks.get(entry.target);
					viewportCallbacks.delete(entry.target);
					callback?.();
				}
			},
			{ rootMargin: "300px 0px" },
		);
	}
	return sharedViewportObserver;
}

function observeNearViewport(el: Element, onEnter: () => void): () => void {
	const observer = getSharedViewportObserver();
	if (!observer) {
		onEnter();
		return () => {};
	}
	viewportCallbacks.set(el, onEnter);
	observer.observe(el);
	return () => {
		observer.unobserve(el);
		viewportCallbacks.delete(el);
	};
}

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
	const effectiveLoading = priority === "high" ? "eager" : loading;
	const shouldSsrThumbhash = effectiveLoading === "eager";

	const containerRef = useRef<HTMLDivElement>(null);
	const imgRef = useRef<HTMLImageElement>(null);
	const [lazyThumbhash, setLazyThumbhash] = useState<{
		hash: string;
		dataUrl: string;
	} | null>(null);
	const thumbhashDataUrl = shouldSsrThumbhash
		? decodeThumbhashToDataUrl(thumbhash)
		: thumbhash && lazyThumbhash?.hash === thumbhash
			? lazyThumbhash.dataUrl
			: null;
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
				const hasThumbhashBackdrop = Boolean(
					thumbhash &&
						(shouldSsrThumbhash || lazyThumbhash?.hash === thumbhash),
				);
				if (loadedImageSrcCache.has(resolvedSrc) || !hasThumbhashBackdrop) {
					markImageSrcLoaded(resolvedSrc);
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
	}, [
		resolvedSrc,
		cancelPendingReveal,
		scheduleSmoothReveal,
		shouldSsrThumbhash,
		thumbhash,
		lazyThumbhash?.hash,
	]);

	useEffect(() => {
		if (
			shouldSsrThumbhash ||
			!thumbhash ||
			!resolvedSrc ||
			hasError ||
			isRevealed
		) {
			return;
		}
		if (lazyThumbhash?.hash === thumbhash) {
			return;
		}
		const container = containerRef.current;
		if (!container) return;

		return observeNearViewport(container, () => {
			if (loadedImageSrcCache.has(resolvedSrc)) return;
			const img = imgRef.current;
			if (img?.complete && img.naturalWidth > 0) return;

			const decoded = decodeThumbhashToDataUrl(thumbhash);
			if (decoded) {
				setLazyThumbhash({ hash: thumbhash, dataUrl: decoded });
			}
		});
	}, [
		shouldSsrThumbhash,
		thumbhash,
		resolvedSrc,
		hasError,
		isRevealed,
		lazyThumbhash?.hash,
	]);

	if (!resolvedSrc || hasError) {
		return <>{fallback}</>;
	}

	const isContain = fit === "contain";
	const fitClass = isContain ? "object-contain" : "object-cover";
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
		<div
			ref={containerRef}
			className={cn("relative overflow-hidden", className)}
		>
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
					if (priority === "high" || loadedImageSrcCache.has(resolvedSrc)) {
						markImageSrcLoaded(resolvedSrc);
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
