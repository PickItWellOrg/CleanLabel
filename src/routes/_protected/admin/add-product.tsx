import {
	useQuery,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import {
	createFileRoute,
	useCanGoBack,
	useNavigate,
	useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ArrowLeft,
	PanelLeftClose,
	PanelLeftOpen,
	RotateCcw,
	ZoomIn,
	ZoomOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { toast } from "sonner";
import { z } from "zod";
import { ProductOpenReportsPanel } from "#/components/admin/ProductOpenReportsPanel";
import { ProductForm } from "#/components/ProductForm";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { getProductImageVariantUrl } from "#/lib/product-image";
import { cn } from "#/lib/utils";
import { productOpenErrorReportsQueryOptions } from "#/queries/error-report-queries";
import { ingredientsQueryOptions } from "#/queries/ingredient-queries";
import {
	categoriesQueryOptions,
	productQueryOptions,
} from "#/queries/product-queries";
import { storesQueryOptions } from "#/queries/store-queries";
import { addProduct, updateProduct } from "#/server/product-functions";

const searchSchema = z.object({
	productId: z.string().optional(),
	reportId: z.string().optional(),
});

export const Route = createFileRoute("/_protected/admin/add-product")({
	component: RouteComponent,
	validateSearch: searchSchema,
	loaderDeps: ({ search: { productId } }) => ({ productId }),
	loader: async ({ context: { queryClient }, deps: { productId } }) => {
		const categoriesPromise = queryClient.query({
			...categoriesQueryOptions(),
			staleTime: "static",
		});
		const storesPromise = queryClient.query({
			...storesQueryOptions(),
			staleTime: "static",
		});
		const ingredientsPromise = queryClient.query({
			...ingredientsQueryOptions(),
			staleTime: "static",
		});
		const productPromise = productId
			? queryClient.query({
					...productQueryOptions(productId),
					staleTime: "static",
				})
			: Promise.resolve(null);
		const openReportsPromise = productId
			? queryClient.query({
					...productOpenErrorReportsQueryOptions(productId),
					staleTime: "static",
				})
			: Promise.resolve([]);
		await Promise.all([
			categoriesPromise,
			storesPromise,
			ingredientsPromise,
			productPromise,
			openReportsPromise,
		]);
	},
});

function RouteComponent() {
	const { productId, reportId } = Route.useSearch();
	const { data: categories } = useSuspenseQuery({
		...categoriesQueryOptions(),
	});
	const { data: stores } = useSuspenseQuery({
		...storesQueryOptions(),
	});
	const { data: ingredientsData } = useSuspenseQuery({
		...ingredientsQueryOptions(),
	});
	const { data: product } = useSuspenseQuery({
		...productQueryOptions(productId),
	});
	const { data: openReports = [] } = useQuery({
		...productOpenErrorReportsQueryOptions(productId ?? ""),
		enabled: Boolean(productId),
	});
	const addProductFn = useServerFn(addProduct);
	const updateProductFn = useServerFn(updateProduct);
	const router = useRouter();
	const canGoBack = useCanGoBack();
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const handleGoBack = () => {
		if (canGoBack) {
			router.history.back();
		} else {
			navigate({ to: "/admin/all-products" });
		}
	};

	const hasFront = Boolean(product?.imageFrontUrl);
	const hasBack = Boolean(product?.imageBackUrl);
	const hasReferencePhotos = hasFront || hasBack;
	const hasBothReference = hasFront && hasBack;

	const [showReferencePanel, setShowReferencePanel] = useState(true);
	const [activeReferenceSide, setActiveReferenceSide] = useState<
		"front" | "back"
	>(product?.imageBackUrl ? "back" : "front");

	const loadedProductId = product?.id;
	const productImageBackUrl = product?.imageBackUrl;

	useEffect(() => {
		if (!loadedProductId) return;
		setActiveReferenceSide(productImageBackUrl ? "back" : "front");
	}, [loadedProductId, productImageBackUrl]);

	const resolvedSide: "front" | "back" =
		activeReferenceSide === "back" && hasBack
			? "back"
			: hasFront
				? "front"
				: "back";
	const activeReferenceUrl =
		resolvedSide === "front" ? product?.imageFrontUrl : product?.imageBackUrl;

	const showReferenceCard = Boolean(
		hasReferencePhotos && showReferencePanel && activeReferenceUrl,
	);
	const hasOpenReports = Boolean(product && openReports.length > 0);
	const showLeftColumn = showReferenceCard || hasOpenReports;

	return (
		<div className="w-full px-4 md:px-6 mt-4 mb-12 flex flex-col items-center">
			<div
				className={cn(
					"w-full space-y-4",
					showLeftColumn ? "max-w-7xl" : "max-w-5xl",
				)}
			>
				{(Boolean(productId) || hasReferencePhotos) && (
					<div className="flex flex-wrap items-center justify-between gap-2">
						{Boolean(productId) && (
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={handleGoBack}
								className="gap-1.5"
							>
								<ArrowLeft className="w-4 h-4" aria-hidden="true" />
								<span>Back to products</span>
							</Button>
						)}
						{hasReferencePhotos && (
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => setShowReferencePanel((prev) => !prev)}
								className="gap-1.5"
							>
								{showReferencePanel ? (
									<>
										<PanelLeftClose className="w-4 h-4" aria-hidden="true" />
										<span>Hide reference photo</span>
									</>
								) : (
									<>
										<PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
										<span>Show reference photo</span>
									</>
								)}
							</Button>
						)}
					</div>
				)}

				<div
					className={cn(
						"w-full",
						showLeftColumn
							? "grid grid-cols-1 lg:grid-cols-[340px_1fr] xl:grid-cols-[380px_1fr] gap-6 items-start"
							: "block",
					)}
				>
					{showLeftColumn && (
						<div className="lg:sticky lg:top-4 space-y-4">
							{showReferenceCard && activeReferenceUrl && (
								<Card className="py-0 gap-0 overflow-hidden border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
									<div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
										<span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
											Reference Photo
										</span>
										{hasBothReference ? (
											<Tabs
												value={resolvedSide}
												onValueChange={(val) => {
													if (val === "front" || val === "back") {
														setActiveReferenceSide(val);
													}
												}}
											>
												<TabsList className="h-auto p-0.5">
													<TabsTrigger
														value="front"
														className="px-2.5 py-1 text-xs"
													>
														Front
													</TabsTrigger>
													<TabsTrigger
														value="back"
														className="px-2.5 py-1 text-xs"
													>
														Back
													</TabsTrigger>
												</TabsList>
											</Tabs>
										) : (
											<span className="text-xs font-medium text-muted-foreground">
												{resolvedSide === "front" ? "Front" : "Back"}
											</span>
										)}
									</div>
									<div className="relative bg-secondary min-h-64 flex flex-col items-center justify-center overflow-hidden">
										<TransformWrapper
											key={`${product?.id ?? "new"}-${resolvedSide}`}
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
															display: "flex",
															alignItems: "center",
															justifyContent: "center",
														}}
													>
														<img
															src={getProductImageVariantUrl(
																activeReferenceUrl,
																"display",
															)}
															alt={
																resolvedSide === "front"
																	? "Front reference"
																	: "Back reference"
															}
															className={cn(
																"w-full h-auto object-contain p-2 select-none",
																hasOpenReports
																	? "max-h-[44vh]"
																	: "max-h-[60vh]",
															)}
														/>
													</TransformComponent>
													<div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 flex items-center justify-between gap-2 w-full">
														<span className="text-[11px] text-muted-foreground">
															Drag or scroll to zoom
														</span>
														<div className="inline-flex items-center gap-1">
															<Button
																type="button"
																variant="ghost"
																size="icon-xs"
																aria-label="Zoom out"
																onClick={() => zoomOut()}
															>
																<ZoomOut
																	className="size-3.5"
																	aria-hidden="true"
																/>
															</Button>
															<Button
																type="button"
																variant="ghost"
																size="xs"
																aria-label="Reset zoom"
																onClick={() => resetTransform()}
															>
																<RotateCcw
																	className="size-3"
																	aria-hidden="true"
																/>
																<span>Reset</span>
															</Button>
															<Button
																type="button"
																variant="ghost"
																size="icon-xs"
																aria-label="Zoom in"
																onClick={() => zoomIn()}
															>
																<ZoomIn
																	className="size-3.5"
																	aria-hidden="true"
																/>
															</Button>
														</div>
													</div>
												</>
											)}
										</TransformWrapper>
									</div>
								</Card>
							)}
							{product && hasOpenReports && (
								<ProductOpenReportsPanel
									productId={product.id}
									reports={openReports}
									highlightedReportId={reportId}
								/>
							)}
						</div>
					)}
					<Card className="w-full min-w-0">
						<CardContent>
							<ProductForm
								key={product?.id ?? "new"}
								isAdmin={true}
								categories={categories}
								stores={stores}
								ingredients={ingredientsData?.data || []}
								defaultValues={
									product
										? {
												barcode: product.barcode || "",
												name: product.name,
												brand: product.brand,
												categoryIds:
													product.productCategories?.map(
														(pc: any) => pc.categoryId,
													) || [],
												ingredientIds:
													product.productIngredients?.map(
														(pi: any) => pi.ingredientId,
													) || [],
												score: product.score,
												status: product.status,
												rawIngredientsText: product.rawIngredientsText || "",
												highlightedAdditives:
													product.highlightedAdditives ?? null,
												imageFront: product.imageFrontUrl || undefined,
												imageFrontThumbhash:
													product.imageFrontThumbhash ?? null,
												imageBack: product.imageBackUrl || undefined,
												imageBackThumbhash: product.imageBackThumbhash ?? null,
												storeIds:
													product.productStores?.map((ps: any) => ps.storeId) ||
													[],
											}
										: undefined
								}
								onSubmit={async (values) => {
									if (!values.storeIds || values.storeIds.length === 0) {
										toast.error("Please select at least one store.");
										return;
									}

									try {
										if (product) {
											await updateProductFn({
												data: {
													id: product.id,
													...values,
													categoryIds: values.categoryIds,
													imageFrontUrl:
														values.imageFront === null
															? null
															: typeof values.imageFront === "string"
																? values.imageFront
																: undefined,
													imageFrontThumbhash: values.imageFrontThumbhash,
													imageBackUrl:
														values.imageBack === null
															? null
															: typeof values.imageBack === "string"
																? values.imageBack
																: undefined,
													imageBackThumbhash: values.imageBackThumbhash,
													storeIds: values.storeIds,
													ingredientIds: values.ingredientIds,
													highlightedAdditives: values.highlightedAdditives,
												},
											});
											toast.success("Product updated successfully!");
										} else {
											await addProductFn({
												data: {
													barcode: values.barcode,
													name: values.name,
													brand: values.brand,
													categoryIds: values.categoryIds,
													score: values.score,
													status: values.status || "approved",
													rawIngredientsText: values.rawIngredientsText,
													highlightedAdditives: values.highlightedAdditives,
													imageFrontUrl:
														typeof values.imageFront === "string"
															? values.imageFront
															: undefined,
													imageFrontThumbhash: values.imageFrontThumbhash,
													imageBackUrl:
														typeof values.imageBack === "string"
															? values.imageBack
															: undefined,
													imageBackThumbhash: values.imageBackThumbhash,
													storeIds: values.storeIds,
													ingredientIds: values.ingredientIds,
												},
											});
											toast.success("Product created successfully!");
										}

										queryClient.invalidateQueries({ queryKey: ["homeData"] });
										queryClient.invalidateQueries({
											queryKey: ["allProducts"],
										});
										queryClient.invalidateQueries({
											queryKey: ["searchResults"],
										});
										queryClient.invalidateQueries({ queryKey: ["categories"] });
										queryClient.invalidateQueries({
											queryKey: ["activeCategories"],
										});
										if (product) {
											queryClient.invalidateQueries({
												queryKey: ["productDetails", product.id],
											});
											queryClient.invalidateQueries({
												queryKey: ["product", product.id],
											});
										}

										handleGoBack();
									} catch (e) {
										console.error(e);
										toast.error("Failed to submit product.");
									}
								}}
							/>
						</CardContent>
					</Card>
				</div>
			</div>
		</div>
	);
}
