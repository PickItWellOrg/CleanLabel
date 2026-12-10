import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	ArrowLeft,
	CameraIcon,
	CheckCircle2,
	ImageIcon,
	Package,
	Plus,
	Store,
	X,
} from "lucide-react";
import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { StoreAvatar } from "#/components/stores/store-avatar";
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
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { ScoreBadge } from "#/components/ui/score-badge";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Spinner } from "#/components/ui/spinner";
import { useImageUploadMutation } from "#/hooks/use-image-upload-mutation";
import { getLocalizedServerError } from "#/lib/i18n";
import { buildSeoHead } from "#/lib/seo";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { productDetailsQueryOptions } from "#/queries/product-queries";
import { storesQueryOptions } from "#/queries/store-queries";
import { submitProductStore } from "#/server/store-submission-functions";

export const Route = createFileRoute(
	"/_protected/app/products/$productId_/add-store",
)({
	loader: async ({ context: { queryClient }, params: { productId } }) => {
		await Promise.all([
			queryClient.query({
				...productDetailsQueryOptions(productId),
				staleTime: "static",
			}),
			queryClient.query({
				...storesQueryOptions(),
				staleTime: "static",
			}),
		]);
	},
	head: () =>
		buildSeoHead({
			title: m.app_add_store_meta_title(),
			noindex: true,
		}),
	component: AddStoreToProductPage,
});

function AddStoreToProductPage() {
	const router = useRouter();
	const queryClient = useQueryClient();
	const { productId } = Route.useParams();

	const { data: product } = useSuspenseQuery(
		productDetailsQueryOptions(productId),
	);
	const { data: stores } = useSuspenseQuery(storesQueryOptions());

	const [selectedStoreId, setSelectedStoreId] = useState<string>("");
	const [otherStoreName, setOtherStoreName] = useState<string>("");
	const [photoFile, setPhotoFile] = useState<File | null>(null);
	const [photoPreview, setPhotoPreview] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
	const [statusMessage, setStatusMessage] = useState<string>("");
	const [errors, setErrors] = useState<{
		store?: string;
		otherStoreName?: string;
		photo?: string;
	}>({});

	const storeSelectId = useId();
	const storeErrorId = useId();
	const otherStoreId = useId();
	const otherStoreHelpId = useId();
	const otherStoreErrorId = useId();
	const photoInputId = useId();
	const photoHelpId = useId();
	const photoErrorId = useId();

	const storeTriggerRef = useRef<HTMLButtonElement>(null);
	const otherStoreInputRef = useRef<HTMLInputElement>(null);
	const photoInputRef = useRef<HTMLInputElement>(null);
	const cameraInputRef = useRef<HTMLInputElement>(null);
	const photoTriggerRef = useRef<HTMLButtonElement>(null);
	const cameraButtonRef = useRef<HTMLButtonElement>(null);

	const imageUploadMutation = useImageUploadMutation();
	const submitProductStoreFn = useServerFn(submitProductStore);

	useEffect(() => {
		return () => {
			if (photoPreview) {
				URL.revokeObjectURL(photoPreview);
			}
		};
	}, [photoPreview]);

	if (!product) {
		return (
			<div className="bg-[#FAF8F5] dark:bg-[#0E1612] min-h-[65vh] flex items-center justify-center px-4 py-12">
				<Card className="max-w-md w-full py-0 gap-0 bg-white dark:bg-[#16221C] rounded-2xl border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)]">
					<Empty className="py-12 px-6 md:py-12 md:px-6 gap-5">
						<EmptyHeader className="gap-1">
							<EmptyMedia
								variant="icon"
								className="size-12 rounded-full bg-[#F3EFE6] dark:bg-[#1E2C25] text-[#5C665E] dark:text-[#9AA89E] mb-2"
							>
								<Package className="size-6" aria-hidden="true" />
							</EmptyMedia>
							<EmptyTitle className="text-lg font-bold text-[#1B3328] dark:text-[#EDF2EE]">
								<h1>{m.product_not_found_title()}</h1>
							</EmptyTitle>
							<EmptyDescription className="text-sm text-[#5C665E] dark:text-[#9AA89E]">
								{m.product_not_found_desc()}
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							<Button
								asChild
								className="h-auto px-5 py-2.5 rounded-full bg-[#1B4332] text-[#FCE8C6] text-xs font-bold hover:bg-[#245540]"
							>
								<Link to="/app">{m.product_return_home()}</Link>
							</Button>
						</EmptyContent>
					</Empty>
				</Card>
			</div>
		);
	}

	const existingStoreIds = new Set(
		product.productStores?.map((ps) => ps.storeId) || [],
	);

	// Filter out stores that are already associated with this product
	const availableStores = (stores || []).filter(
		(s) => !existingStoreIds.has(s.id),
	);

	const handlePhotoChange = (file: File | undefined) => {
		if (!file) return;
		if (photoPreview) {
			URL.revokeObjectURL(photoPreview);
		}
		setPhotoFile(file);
		setPhotoPreview(URL.createObjectURL(file));
		setErrors((prev) => ({ ...prev, photo: undefined }));
	};

	const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
		if (e.target.files?.[0]) {
			handlePhotoChange(e.target.files[0]);
		}
		e.target.value = "";
	};

	const removePhoto = () => {
		setPhotoFile(null);
		if (photoPreview) {
			URL.revokeObjectURL(photoPreview);
		}
		setPhotoPreview(null);
		if (photoInputRef.current) {
			photoInputRef.current.value = "";
		}
		if (cameraInputRef.current) {
			cameraInputRef.current.value = "";
		}
	};

	const validate = () => {
		const newErrors: {
			store?: string;
			otherStoreName?: string;
			photo?: string;
		} = {};

		if (!selectedStoreId) {
			newErrors.store = m.add_store_error_select();
		} else if (selectedStoreId === "other" && !otherStoreName.trim()) {
			newErrors.otherStoreName = m.add_store_error_name();
		}

		if (!photoFile) {
			newErrors.photo = m.add_store_error_photo();
		}

		setErrors(newErrors);

		if (newErrors.store) {
			storeTriggerRef.current?.focus();
		} else if (newErrors.otherStoreName) {
			otherStoreInputRef.current?.focus();
		} else if (newErrors.photo) {
			if (cameraButtonRef.current?.offsetParent) {
				cameraButtonRef.current.focus();
			} else {
				photoTriggerRef.current?.focus();
			}
		}

		return Object.keys(newErrors).length === 0;
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!validate() || !photoFile) return;

		try {
			setIsSubmitting(true);
			setStatusMessage(m.add_store_uploading_photo());

			const publicUrl = await imageUploadMutation.mutateAsync({
				file: photoFile,
				type: "front",
			});

			setStatusMessage(m.add_store_submitting_report());

			await submitProductStoreFn({
				data: {
					productId: product.id,
					storeId: selectedStoreId !== "other" ? selectedStoreId : undefined,
					otherStoreName:
						selectedStoreId === "other" ? otherStoreName.trim() : undefined,
					proofImageUrl: publicUrl,
				},
			});

			queryClient.invalidateQueries({
				queryKey: ["productDetails", product.id],
			});
			queryClient.invalidateQueries({
				queryKey: ["pendingStoreSubmissionsCount"],
			});

			toast.success(m.add_store_success());
			router.history.back();
		} catch (error: unknown) {
			console.error("Failed to submit store report:", error);
			toast.error(getLocalizedServerError(error, m.add_store_error_submit()));
		} finally {
			setIsSubmitting(false);
			setStatusMessage("");
		}
	};

	return (
		<div className="bg-[#FAF8F5] dark:bg-[#0E1612]">
			{/* Sticky Botanical Sub-Header */}
			<div className="sticky top-0 md:top-16 z-30 bg-[#FDFBF7]/95 dark:bg-[#131F19]/95 backdrop-blur-md border-b border-[#EAE4D7] dark:border-[#24362D]">
				<div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-3">
					<div className="flex items-center gap-2.5 min-w-0">
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => router.history.back()}
							className="h-auto min-h-9 gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] text-xs font-semibold text-[#1B3328] dark:text-[#EDF2EE] hover:border-[#2D5A44] hover:bg-[#E3EDE7]/50 dark:hover:bg-[#1E3A2C] shrink-0"
						>
							<ArrowLeft className="size-3.5" aria-hidden="true" />
							<span>{m.common_back()}</span>
						</Button>
						<span className="text-sm font-semibold text-[#5C665E] dark:text-[#9AA89E] truncate">
							{m.add_store_header_title()}
						</span>
					</div>

					<ScoreBadge score={product.score} size="sm" />
				</div>
			</div>

			<main className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-9 space-y-6">
				{/* Product Summary Card */}
				<Card
					asChild
					className="py-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)] p-4 sm:p-5 flex-row gap-4 items-center"
				>
					<section aria-label={m.add_store_summary_aria()}>
						{product.imageFrontUrl ? (
							<div className="w-16 h-20 rounded-xl bg-[#F5F1E8] dark:bg-[#1A2821] border border-[#EAE4D7] dark:border-[#24362D] p-1.5 flex items-center justify-center shrink-0">
								<img
									src={product.imageFrontUrl}
									alt={product.name}
									className="w-full h-full object-contain"
								/>
							</div>
						) : (
							<div className="w-16 h-20 rounded-xl bg-[#F5F1E8] dark:bg-[#1A2821] border border-[#EAE4D7] dark:border-[#24362D] flex items-center justify-center text-[#9AA09A] dark:text-slate-500 shrink-0">
								<Package className="w-7 h-7 opacity-65" aria-hidden="true" />
							</div>
						)}

						<div className="min-w-0 flex-1">
							{product.brand && (
								<p className="text-[11px] font-bold uppercase tracking-wider text-[#2D5A44] dark:text-emerald-400 truncate">
									{product.brand}
								</p>
							)}
							<h2 className="font-extrabold text-[#1B3328] dark:text-[#FBF4E6] text-base sm:text-lg leading-snug truncate mt-0.5">
								{product.name}
							</h2>

							<div className="mt-2 flex flex-wrap items-center gap-1.5">
								<span className="text-[11px] font-semibold text-[#5C665E] dark:text-[#9AA89E]">
									{m.add_store_listed_at()}
								</span>
								{product.productStores && product.productStores.length > 0 ? (
									product.productStores.map(({ store }) => (
										<Badge
											key={store.id}
											variant="outline"
											className="gap-1.5 rounded-full bg-[#F6F3EB] dark:bg-[#1E2C25] text-[#243B30] dark:text-[#CBE3D4] px-2 py-0.5 text-[11px] font-semibold border-[#EAE4D7] dark:border-[#2B3D33]"
										>
											<StoreAvatar
												name={store.name}
												logoUrl={store.logoUrl}
												size="xs"
												className="w-4 h-4 text-[8px]"
											/>
											<span>{store.name}</span>
										</Badge>
									))
								) : (
									<span className="text-xs italic text-[#7D857E] dark:text-[#8E9B92]">
										{m.add_store_no_stores_yet()}
									</span>
								)}
							</div>
						</div>
					</section>
				</Card>

				{/* Submission Form Card */}
				<Card
					asChild
					className="py-0 gap-0 rounded-3xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_4px_20px_rgba(27,67,50,0.04)] overflow-hidden"
				>
					<section aria-labelledby="report-store-heading">
						<div className="p-5 sm:p-6 border-b border-[#F0EAE0] dark:border-[#22332A] bg-[#FAF8F5]/65 dark:bg-[#121D17]/60 flex items-start gap-3.5">
							<span className="w-11 h-11 rounded-2xl bg-[#E3EDE7] dark:bg-[#1E3A2C] border border-[#C8DBD0] dark:border-[#2E5440] text-[#1B4332] dark:text-[#CBE3D4] flex items-center justify-center shrink-0">
								<Store className="w-5 h-5" aria-hidden="true" />
							</span>
							<div className="min-w-0">
								<h1
									id="report-store-heading"
									className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1B3328] dark:text-[#FBF4E6]"
								>
									{m.add_store_heading()}
								</h1>
								<p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#9AA89E] mt-1 leading-relaxed">
									{m.add_store_subtitle()}
								</p>
							</div>
						</div>

						<form
							noValidate
							onSubmit={handleSubmit}
							className="p-5 sm:p-6 space-y-6"
						>
							{/* Store Dropdown */}
							<div>
								<Label
									htmlFor={storeSelectId}
									className="block text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E] leading-normal mb-2"
								>
									{m.add_store_select_label()}{" "}
									<span
										className="text-rose-600 dark:text-rose-400"
										aria-hidden="true"
									>
										*
									</span>
								</Label>
								<Select
									value={selectedStoreId}
									onValueChange={(val) => {
										setSelectedStoreId(val);
										setErrors((prev) => ({
											...prev,
											store: undefined,
											otherStoreName: undefined,
										}));
									}}
								>
									<SelectTrigger
										ref={storeTriggerRef}
										id={storeSelectId}
										aria-required="true"
										aria-invalid={Boolean(errors.store)}
										aria-describedby={errors.store ? storeErrorId : undefined}
										className={cn(
											"w-full data-[size=default]:h-auto min-h-11 pointer-coarse:min-h-12 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] dark:bg-[#121D17] border-[#EAE4D7] dark:border-[#2B3D33] text-base sm:text-sm text-[#1B3328] dark:text-[#EDF2EE] shadow-none cursor-pointer focus-visible:ring-[#2D5A44]/40 focus-visible:border-[#2D5A44]",
											errors.store &&
												"border-rose-500 dark:border-rose-500 focus-visible:ring-rose-500/30",
										)}
									>
										<SelectValue
											placeholder={m.add_store_select_placeholder()}
										/>
									</SelectTrigger>
									<SelectContent className="max-h-64 rounded-xl border-[#EAE4D7] dark:border-[#24362D] bg-white dark:bg-[#16221C] shadow-xl">
										{availableStores.map((store) => (
											<SelectItem
												key={store.id}
												value={store.id}
												className="min-h-10 rounded-lg text-sm text-[#1B3328] dark:text-[#EDF2EE] cursor-pointer"
											>
												<div className="flex items-center gap-2.5">
													<StoreAvatar
														name={store.name}
														logoUrl={store.logoUrl}
														size="xs"
													/>
													<span>{store.name}</span>
												</div>
											</SelectItem>
										))}
										<SelectItem
											value="other"
											className="min-h-10 rounded-lg text-sm font-semibold text-[#1B4332] dark:text-emerald-400 cursor-pointer"
										>
											<div className="flex items-center gap-2">
												<Plus className="w-4 h-4" aria-hidden="true" />
												<span>{m.add_store_other_option()}</span>
											</div>
										</SelectItem>
									</SelectContent>
								</Select>
								{errors.store && (
									<p
										id={storeErrorId}
										role="alert"
										className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400"
									>
										{errors.store}
									</p>
								)}
							</div>

							{/* Other Store Name input if "other" is selected */}
							{selectedStoreId === "other" && (
								<div className="animate-in fade-in slide-in-from-top-2 duration-200">
									<Label
										htmlFor={otherStoreId}
										className="block text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E] leading-normal mb-2"
									>
										{m.add_store_name_label()}{" "}
										<span
											className="text-rose-600 dark:text-rose-400"
											aria-hidden="true"
										>
											*
										</span>
									</Label>
									<Input
										ref={otherStoreInputRef}
										id={otherStoreId}
										name="otherStoreName"
										type="text"
										required
										autoComplete="organization"
										enterKeyHint="done"
										maxLength={120}
										placeholder={m.add_store_name_placeholder()}
										value={otherStoreName}
										aria-invalid={Boolean(errors.otherStoreName)}
										aria-describedby={
											errors.otherStoreName
												? `${otherStoreHelpId} ${otherStoreErrorId}`
												: otherStoreHelpId
										}
										onChange={(e) => {
											setOtherStoreName(e.target.value);
											if (errors.otherStoreName && e.target.value.trim()) {
												setErrors((prev) => ({
													...prev,
													otherStoreName: undefined,
												}));
											}
										}}
										className={cn(
											"h-auto min-h-11 pointer-coarse:min-h-12 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] dark:bg-[#121D17] border-[#EAE4D7] dark:border-[#2B3D33] font-[inherit] text-base sm:text-sm text-[#1B3328] dark:text-[#EDF2EE] placeholder:text-[#7D857E] dark:placeholder:text-[#8E9B92] shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A44]/40 focus-visible:border-[#2D5A44] transition-colors",
											errors.otherStoreName &&
												"border-rose-500 dark:border-rose-500 focus-visible:ring-rose-500/30 focus-visible:border-rose-500",
										)}
									/>
									{errors.otherStoreName && (
										<p
											id={otherStoreErrorId}
											role="alert"
											className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400"
										>
											{errors.otherStoreName}
										</p>
									)}
									<p
										id={otherStoreHelpId}
										className="mt-1.5 text-xs text-[#5C665E] dark:text-[#9AA89E]"
									>
										{m.add_store_name_help()}
									</p>
								</div>
							)}

							{/* Photo Upload / Capture */}
							<div>
								<Label
									htmlFor={photoInputId}
									className="block text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E] leading-normal"
								>
									{m.add_store_photo_label()}{" "}
									<span
										className="text-rose-600 dark:text-rose-400"
										aria-hidden="true"
									>
										*
									</span>
								</Label>
								<p
									id={photoHelpId}
									className="mt-1 mb-2.5 text-xs text-[#5C665E] dark:text-[#9AA89E]"
								>
									{m.add_store_photo_help()}
								</p>

								{photoPreview ? (
									<div className="relative rounded-2xl overflow-hidden border border-[#EAE4D7] dark:border-[#24362D] bg-[#F5F1E8] dark:bg-[#1A2821] aspect-4/3 max-h-72 w-full flex items-center justify-center p-3">
										<img
											src={photoPreview}
											alt={m.add_store_photo_preview_alt()}
											className="w-full h-full object-contain"
										/>
										<Button
											type="button"
											variant="outline"
											size="icon"
											onClick={removePhoto}
											aria-label={m.add_store_photo_remove()}
											className="absolute top-2.5 right-2.5 size-9 rounded-full bg-white/95 dark:bg-[#16221C]/95 border-[#EAE4D7] dark:border-[#2C4035] text-[#1B3328] dark:text-[#EDF2EE] hover:text-rose-700 hover:border-rose-300 hover:bg-white dark:hover:bg-[#16221C] shadow-md"
										>
											<X className="size-4" aria-hidden="true" />
										</Button>
									</div>
								) : (
									<>
										<input
											ref={photoInputRef}
											id={photoInputId}
											name="proofPhoto"
											type="file"
											accept="image/*"
											required
											className="sr-only"
											onChange={handleFileInputChange}
										/>
										<input
											ref={cameraInputRef}
											type="file"
											accept="image/*"
											capture="environment"
											className="sr-only"
											onChange={handleFileInputChange}
										/>
										<button
											ref={photoTriggerRef}
											type="button"
											onClick={() => photoInputRef.current?.click()}
											aria-invalid={Boolean(errors.photo)}
											aria-describedby={
												errors.photo
													? `${photoHelpId} ${photoErrorId}`
													: photoHelpId
											}
											className={cn(
												"w-full border-2 border-dashed rounded-2xl p-6 sm:p-8 flex pointer-coarse:hidden flex-col items-center justify-center text-center transition-colors bg-[#FAF8F5]/70 dark:bg-[#121D17]/60 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D5A44]/50 focus-visible:border-[#2D5A44]",
												errors.photo
													? "border-rose-400 dark:border-rose-600 bg-rose-50/40 dark:bg-rose-950/15"
													: "border-[#DCD4C3] dark:border-[#2A3D33] hover:border-[#2D5A44] dark:hover:border-[#3D6E54]",
											)}
										>
											<div className="w-14 h-14 rounded-2xl bg-[#E3EDE7] dark:bg-[#1E3A2C] border border-[#C8DBD0] dark:border-[#2E5440] text-[#1B4332] dark:text-[#CBE3D4] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
												<CameraIcon className="w-7 h-7" aria-hidden="true" />
											</div>
											<p className="font-bold text-sm text-[#1B3328] dark:text-[#EDF2EE]">
												{m.add_store_photo_tap()}
											</p>
											<p className="text-xs text-[#5C665E] dark:text-[#9AA89E] mt-1">
												{m.add_store_photo_formats()}
											</p>
										</button>
										<div
											className={cn(
												"border-2 border-dashed rounded-2xl p-6 hidden pointer-coarse:flex flex-col items-center justify-center text-center transition-colors bg-[#FAF8F5]/70 dark:bg-[#121D17]/60",
												errors.photo
													? "border-rose-400 dark:border-rose-600 bg-rose-50/40 dark:bg-rose-950/15"
													: "border-[#DCD4C3] dark:border-[#2A3D33]",
											)}
										>
											<div className="w-14 h-14 rounded-2xl bg-[#E3EDE7] dark:bg-[#1E3A2C] border border-[#C8DBD0] dark:border-[#2E5440] text-[#1B4332] dark:text-[#CBE3D4] flex items-center justify-center mb-3">
												<CameraIcon className="w-7 h-7" aria-hidden="true" />
											</div>
											<p className="font-bold text-sm text-[#1B3328] dark:text-[#EDF2EE]">
												{m.add_store_photo_tap()}
											</p>
											<p className="text-xs text-[#5C665E] dark:text-[#9AA89E] mt-1">
												{m.add_store_photo_formats()}
											</p>
											<div className="flex flex-wrap items-center justify-center gap-2.5 mt-4 w-full">
												<Button
													ref={cameraButtonRef}
													type="button"
													size="sm"
													onClick={() => cameraInputRef.current?.click()}
													aria-invalid={Boolean(errors.photo)}
													aria-describedby={
														errors.photo
															? `${photoHelpId} ${photoErrorId}`
															: photoHelpId
													}
													className="min-h-10 rounded-full bg-[#1B4332] hover:bg-[#245540] text-[#FCE8C6] px-4 font-semibold"
												>
													<CameraIcon className="size-4" aria-hidden="true" />
													<span>{m.add_store_photo_camera()}</span>
												</Button>
												<Button
													type="button"
													variant="outline"
													size="sm"
													onClick={() => photoInputRef.current?.click()}
													className="min-h-10 rounded-full px-4 font-semibold border-[#DCD4C3] dark:border-[#2A3D33] bg-white dark:bg-[#16221C]"
												>
													<ImageIcon className="size-4" aria-hidden="true" />
													<span>{m.add_store_photo_gallery()}</span>
												</Button>
											</div>
										</div>
									</>
								)}

								{errors.photo && (
									<p
										id={photoErrorId}
										role="alert"
										className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400"
									>
										{errors.photo}
									</p>
								)}
							</div>

							{/* Submit Button */}
							<Button
								type="submit"
								disabled={isSubmitting}
								className="w-full h-auto min-h-12 px-5 py-3 rounded-full bg-[#1B4332] hover:bg-[#245540] text-[#FCE8C6] text-sm font-bold shadow-[0_6px_18px_rgba(27,67,50,0.18)] gap-2"
							>
								{isSubmitting ? (
									<>
										<Spinner className="size-4.5" aria-hidden="true" />
										<span>
											{statusMessage || m.add_store_submitting_default()}
										</span>
									</>
								) : (
									<>
										<CheckCircle2 className="size-4.5" aria-hidden="true" />
										<span>{m.add_store_submit()}</span>
									</>
								)}
							</Button>
						</form>
					</section>
				</Card>
			</main>
		</div>
	);
}
