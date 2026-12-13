/** biome-ignore-all lint/correctness/noChildrenProp: The official documentation provides this pattern */
import { useForm } from "@tanstack/react-form";
import {
	AlertTriangle,
	CameraIcon,
	CheckCircle2,
	Highlighter,
	ImageIcon,
	Maximize2,
	Plus,
	RefreshCw,
	Sparkles,
	Trash2,
	Upload,
	X,
} from "lucide-react";
import {
	type ChangeEvent,
	type DragEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import { AddCategoryDialog } from "#/components/AddCategoryDialog";
import { AddIngredientDialog } from "#/components/AddIngredientDialog";
import { AddStoreDialog } from "#/components/AddStoreDialog";
import { HighlightedIngredientsText } from "#/components/HighlightedIngredientsText";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Combobox,
	ComboboxChip,
	ComboboxChips,
	ComboboxChipsInput,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxItem,
	ComboboxList,
	ComboboxValue,
} from "#/components/ui/combobox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { Textarea } from "#/components/ui/textarea";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { useProductImageUploadMutation } from "#/hooks/use-image-upload-mutation";
import {
	detectAdditiveCandidates,
	isPhraseFoundInText,
	mergeAdditivePhrase,
	normalizeAdditivePhrase,
	suggestScoreFromAdditivesCount,
} from "#/lib/additive-highlighting";
import { getProductImageVariantUrl } from "#/lib/product-image";
import { cn } from "#/lib/utils";

export type ProductFormValues = {
	barcode: string;
	name: string;
	brand: string;
	categoryIds: string[];
	ingredientIds: string[];
	score: "gold" | "silver" | "bronze" | "none";
	status: "pending_review" | "approved" | "rejected";
	rawIngredientsText: string;
	highlightedAdditives: string[] | null;
	imageFront: string | File | null | undefined;
	imageFrontThumbhash?: string | null;
	imageBack: string | File | null | undefined;
	imageBackThumbhash?: string | null;
	storeIds: string[];
};

type PhotoFieldValue = string | File | null | undefined;

const IMAGE_FILE_EXTENSION_RE = /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i;

function isImageFile(file: File): boolean {
	if (file.type.startsWith("image/")) {
		return true;
	}
	if (file.type === "" || file.type === "application/octet-stream") {
		return IMAGE_FILE_EXTENSION_RE.test(file.name);
	}
	return false;
}

function hasDraggedFiles(e: DragEvent): boolean {
	return Array.from(e.dataTransfer?.types ?? []).includes("Files");
}

function getFieldErrorId(fieldName: string) {
	return `${fieldName}-error`;
}

function shouldShowFieldError(field: any): boolean {
	return Boolean(
		(field.state.meta.isTouched ||
			field.state.meta.isDirty ||
			field.form?.state?.isSubmitted ||
			field.state.meta.errorMap?.onSubmit) &&
			field.state.meta.errors.length > 0,
	);
}

function usePhotoPreviewUrl(value: PhotoFieldValue) {
	const [objectUrl, setObjectUrl] = useState<string | null>(null);

	useEffect(() => {
		if (value instanceof File) {
			const url = URL.createObjectURL(value);
			setObjectUrl(url);
			return () => URL.revokeObjectURL(url);
		}
		setObjectUrl(null);
		return undefined;
	}, [value]);

	if (value instanceof File) return objectUrl;
	if (typeof value === "string" && value.length > 0) return value;
	return null;
}

function PhotoUploadCard({
	id,
	label,
	emptyPrompt,
	value,
	onChange,
	onPreview,
	field,
}: {
	id: string;
	label: string;
	emptyPrompt: string;
	value: PhotoFieldValue;
	onChange: (next: File | null) => void;
	onPreview: () => void;
	field: any;
}) {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const cameraInputRef = useRef<HTMLInputElement>(null);
	const dragDepthRef = useRef(0);
	const [isDragging, setIsDragging] = useState(false);
	const previewUrl = usePhotoPreviewUrl(value);
	const cardPreviewSrc =
		previewUrl && typeof value === "string"
			? getProductImageVariantUrl(previewUrl, "display")
			: previewUrl;

	const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (file) {
			onChange(file);
		}
		e.target.value = "";
	};

	const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
		if (!hasDraggedFiles(e)) return;
		e.preventDefault();
		e.stopPropagation();
		dragDepthRef.current += 1;
		setIsDragging(true);
	};

	const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
		if (!hasDraggedFiles(e)) return;
		e.preventDefault();
		e.stopPropagation();
		e.dataTransfer.dropEffect = "copy";
		if (!isDragging) {
			setIsDragging(true);
		}
	};

	const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
		if (!hasDraggedFiles(e)) return;
		e.preventDefault();
		e.stopPropagation();
		dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
		if (dragDepthRef.current === 0) {
			setIsDragging(false);
		}
	};

	const handleDrop = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		e.stopPropagation();
		dragDepthRef.current = 0;
		setIsDragging(false);

		const file = e.dataTransfer?.files?.[0];
		if (!file) return;

		if (!isImageFile(file)) {
			toast.error("Please drop an image file.");
			return;
		}

		onChange(file);
	};

	return (
		<div className="flex flex-col gap-y-2">
			<Label htmlFor={id} className="flex-col items-start justify-end flex-1">
				{label}
			</Label>
			<section
				aria-label={`${label} dropzone`}
				className="flex flex-1 flex-col justify-end"
				onDragEnter={handleDragEnter}
				onDragOver={handleDragOver}
				onDragLeave={handleDragLeave}
				onDrop={handleDrop}
			>
				<input
					ref={fileInputRef}
					id={id}
					type="file"
					accept="image/*"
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
				{cardPreviewSrc ? (
					<div
						className={cn(
							"relative rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs transition-colors",
							isDragging && "border-primary ring-2 ring-primary/20",
						)}
					>
						{isDragging && (
							<div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/85 backdrop-blur-[1px] text-primary text-sm font-medium">
								<Upload className="size-6" aria-hidden="true" />
								<span>Drop image to replace</span>
							</div>
						)}
						<button
							type="button"
							onClick={onPreview}
							aria-label={`Preview full ${label.toLowerCase()}`}
							className="relative flex h-56 sm:h-64 w-full items-center justify-center bg-secondary p-3 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
						>
							<img
								src={cardPreviewSrc}
								alt={`${label} preview`}
								className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-200 group-hover:scale-[1.02]"
							/>
							<Badge
								variant="outline"
								aria-hidden="true"
								className="absolute bottom-2.5 right-2.5 bg-white/90 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 shadow-xs"
							>
								<Maximize2 className="size-3" aria-hidden="true" />
								<span>View full</span>
							</Badge>
						</button>
						<div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-2">
							<span className="text-xs text-muted-foreground">
								Full image shown — uploaded without cropping
							</span>
							<div className="flex items-center gap-1.5 ml-auto">
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="h-7 px-2 text-xs"
									onClick={onPreview}
								>
									<Maximize2 className="size-3.5" aria-hidden="true" />
									<span>Preview</span>
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="inline-flex pointer-coarse:hidden h-7 px-2.5 text-xs"
									onClick={() => fileInputRef.current?.click()}
								>
									<RefreshCw className="size-3.5" aria-hidden="true" />
									<span>Change</span>
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="hidden pointer-coarse:inline-flex h-7 px-2.5 text-xs"
									onClick={() => cameraInputRef.current?.click()}
								>
									<CameraIcon className="size-3.5" aria-hidden="true" />
									<span>Camera</span>
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="hidden pointer-coarse:inline-flex h-7 px-2.5 text-xs"
									onClick={() => fileInputRef.current?.click()}
								>
									<ImageIcon className="size-3.5" aria-hidden="true" />
									<span>Gallery</span>
								</Button>
								<Tooltip>
									<TooltipTrigger asChild>
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											aria-label={`Remove ${label.toLowerCase()}`}
											className="h-7 w-7 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
											onClick={() => {
												if (fileInputRef.current) {
													fileInputRef.current.value = "";
												}
												if (cameraInputRef.current) {
													cameraInputRef.current.value = "";
												}
												onChange(null);
											}}
										>
											<Trash2 className="size-3.5" aria-hidden="true" />
										</Button>
									</TooltipTrigger>
									<TooltipContent>Remove photo</TooltipContent>
								</Tooltip>
							</div>
						</div>
					</div>
				) : (
					<>
						<button
							type="button"
							onClick={() => fileInputRef.current?.click()}
							className={cn(
								"border-2 border-dashed rounded-xl p-4 flex pointer-coarse:hidden flex-col items-center justify-center text-center cursor-pointer transition-colors min-h-56 sm:min-h-64 w-full",
								isDragging
									? "border-primary bg-primary/5"
									: "border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50",
							)}
						>
							<CameraIcon className="w-8 h-8 text-slate-400 mb-2" />
							<span className="text-sm font-medium text-slate-600 dark:text-slate-300">
								{isDragging ? "Drop image here" : emptyPrompt}
							</span>
							<span className="text-xs text-muted-foreground mt-1">
								Click to choose an image, or drag &amp; drop
							</span>
						</button>
						<div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-5 hidden pointer-coarse:flex flex-col items-center justify-center text-center min-h-56 sm:min-h-64 w-full gap-3">
							<CameraIcon
								className="w-8 h-8 text-slate-400"
								aria-hidden="true"
							/>
							<span className="text-sm font-medium text-slate-600 dark:text-slate-300">
								{emptyPrompt}
							</span>
							<div className="flex flex-wrap items-center justify-center gap-2 w-full">
								<Button
									type="button"
									variant="default"
									size="sm"
									onClick={() => cameraInputRef.current?.click()}
								>
									<CameraIcon className="size-4" aria-hidden="true" />
									<span>Take photo</span>
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => fileInputRef.current?.click()}
								>
									<ImageIcon className="size-4" aria-hidden="true" />
									<span>Choose from gallery</span>
								</Button>
							</div>
						</div>
					</>
				)}
			</section>
			<FieldInfo field={field} />
		</div>
	);
}

function ProductPhotoPreviewDialog({
	side,
	onSelectSide,
	onClose,
	imageFront,
	imageBack,
}: {
	side: "front" | "back" | null;
	onSelectSide: (side: "front" | "back") => void;
	onClose: () => void;
	imageFront: PhotoFieldValue;
	imageBack: PhotoFieldValue;
}) {
	const frontUrl = usePhotoPreviewUrl(imageFront);
	const backUrl = usePhotoPreviewUrl(imageBack);
	const hasBoth = Boolean(frontUrl && backUrl);
	const resolvedSide: "front" | "back" =
		side === "back" && backUrl ? "back" : frontUrl ? "front" : "back";
	const activeUrl = resolvedSide === "front" ? frontUrl : backUrl;

	return (
		<Dialog
			open={side !== null && Boolean(activeUrl)}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent className="sm:max-w-3xl max-h-[92vh] flex flex-col gap-3 p-4 sm:p-6">
				<DialogHeader className="pr-8">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div>
							<DialogTitle>
								{resolvedSide === "front" ? "Front Photo" : "Back Photo"}
							</DialogTitle>
							<DialogDescription>
								Full uncropped image as it will be uploaded.
							</DialogDescription>
						</div>
						{hasBoth && (
							<Tabs
								value={resolvedSide}
								onValueChange={(value) => {
									if (value === "front" || value === "back") {
										onSelectSide(value);
									}
								}}
							>
								<TabsList>
									<TabsTrigger value="front" className="px-2.5 py-1 text-xs">
										Front
									</TabsTrigger>
									<TabsTrigger value="back" className="px-2.5 py-1 text-xs">
										Back
									</TabsTrigger>
								</TabsList>
							</Tabs>
						)}
					</div>
				</DialogHeader>
				{activeUrl && (
					<div className="rounded-xl bg-secondary border border-border p-3 flex items-center justify-center overflow-hidden min-h-60">
						<img
							src={activeUrl}
							alt={
								resolvedSide === "front"
									? "Front photo full preview"
									: "Back photo full preview"
							}
							className="max-h-[75vh] max-w-full w-auto h-auto object-contain"
						/>
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}

function FieldInfo({ field }: { field: any }) {
	const hasError = shouldShowFieldError(field);

	return (
		<div className="min-h-5 mt-1">
			{hasError ? (
				<p
					id={getFieldErrorId(field.name)}
					role="alert"
					className="text-sm text-red-500 dark:text-red-400"
				>
					{field.state.meta.errors.join(", ")}
				</p>
			) : null}
			{field.state.meta.isValidating ? (
				<span className="text-sm text-slate-500">Validating...</span>
			) : null}
		</div>
	);
}

export function ProductForm({
	isAdmin = false,
	defaultValues,
	categories = [],
	ingredients = [],
	stores = [],
	onSubmit,
}: {
	isAdmin?: boolean;
	defaultValues?: Partial<ProductFormValues>;
	categories?: {
		id: string;
		name: string;
		parentId?: string | null;
		parentName?: string | null;
	}[];
	ingredients?: { id: string; name: string }[];
	stores?: { id: string; name: string }[];
	onSubmit: (values: ProductFormValues) => void | Promise<void>;
}) {
	const [showFullForm, setShowFullForm] = useState(isAdmin);
	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const [selectedLabelText, setSelectedLabelText] = useState("");
	const [previewSide, setPreviewSide] = useState<"front" | "back" | null>(null);

	const updateSelectionFromTextarea = () => {
		const el = textareaRef.current;
		if (!el) return;
		const start = el.selectionStart ?? 0;
		const end = el.selectionEnd ?? 0;
		if (end > start) {
			setSelectedLabelText(el.value.slice(start, end));
		} else {
			setSelectedLabelText("");
		}
	};

	const imageUploadMutation = useProductImageUploadMutation();
	const form = useForm({
		defaultValues: {
			barcode: defaultValues?.barcode || "",
			name: defaultValues?.name || "",
			brand: defaultValues?.brand || "",
			categoryIds: defaultValues?.categoryIds || [],
			ingredientIds: defaultValues?.ingredientIds || [],
			score: defaultValues?.score || "none",
			status: defaultValues?.status || "pending_review",
			rawIngredientsText: defaultValues?.rawIngredientsText || "",
			highlightedAdditives: defaultValues?.highlightedAdditives ?? null,
			imageFront: defaultValues?.imageFront as PhotoFieldValue,
			imageBack: defaultValues?.imageBack as PhotoFieldValue,
			storeIds: defaultValues?.storeIds || [],
		},
		canSubmitWhenInvalid: true,
		onSubmitInvalid: ({ formApi }) => {
			const requiredFieldOrder = [
				{ name: "name", label: "Product Name", elementId: "name" },
				{ name: "brand", label: "Brand", elementId: "brand" },
				{
					name: "categoryIds",
					label: "Category",
					elementId: "main-category",
				},
				{
					name: "storeIds",
					label: "Available At (Stores)",
					elementId: "storeIds-input",
				},
			] as const;

			const invalidFields = requiredFieldOrder.filter(({ name }) => {
				const meta = formApi.state.fieldMeta[name];
				return Boolean(meta?.errors && meta.errors.length > 0);
			});

			if (invalidFields.length > 0) {
				toast.error(
					`Please complete the required fields: ${invalidFields.map((f) => f.label).join(", ")}.`,
				);
				const firstEl = document.getElementById(invalidFields[0].elementId);
				if (firstEl) {
					firstEl.scrollIntoView({ behavior: "smooth", block: "center" });
					firstEl.focus({ preventScroll: true });
				}
			} else {
				toast.error("Please fix the highlighted form errors before saving.");
			}
		},
		onSubmit: async ({ value }) => {
			if (isAdmin && (!value.storeIds || value.storeIds.length === 0)) {
				toast.error("Please select at least one store.");
				return;
			}

			let imageFrontUrl: string | null | undefined =
				value.imageFront === null
					? null
					: typeof value.imageFront === "string"
						? value.imageFront
						: undefined;
			let imageFrontThumbhash: string | null | undefined =
				value.imageFront === null
					? null
					: typeof value.imageFront === "string"
						? value.imageFront === defaultValues?.imageFront
							? (defaultValues?.imageFrontThumbhash ?? null)
							: null
						: undefined;
			let imageBackUrl: string | null | undefined =
				value.imageBack === null
					? null
					: typeof value.imageBack === "string"
						? value.imageBack
						: undefined;
			let imageBackThumbhash: string | null | undefined =
				value.imageBack === null
					? null
					: typeof value.imageBack === "string"
						? value.imageBack === defaultValues?.imageBack
							? (defaultValues?.imageBackThumbhash ?? null)
							: null
						: undefined;

			try {
				if (value.imageFront instanceof File) {
					const uploadedFront = await imageUploadMutation.mutateAsync({
						file: value.imageFront,
						side: "front",
					});
					imageFrontUrl = uploadedFront.url;
					imageFrontThumbhash = uploadedFront.thumbhash;
				}
				if (value.imageBack instanceof File) {
					const uploadedBack = await imageUploadMutation.mutateAsync({
						file: value.imageBack,
						side: "back",
					});
					imageBackUrl = uploadedBack.url;
					imageBackThumbhash = uploadedBack.thumbhash;
				}
			} catch (error) {
				console.error(error);
				toast.error("Failed to upload photo. Please try again.");
				return;
			}

			await onSubmit({
				...value,
				imageFront: imageFrontUrl,
				imageFrontThumbhash,
				imageBack: imageBackUrl,
				imageBackThumbhash,
			});
		},
	});

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				e.stopPropagation();
				form.handleSubmit();
			}}
			className="space-y-6"
		>
			<div className="space-y-4">
				<h2 className="text-lg font-semibold border-b pb-2">Photos</h2>
				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<form.Field
						name="imageFront"
						children={(field) => (
							<PhotoUploadCard
								id="imageFront"
								label="Front Photo"
								emptyPrompt="Add front photo"
								value={field.state.value}
								onChange={(next) => field.handleChange(next)}
								onPreview={() => setPreviewSide("front")}
								field={field}
							/>
						)}
					/>

					<form.Field
						name="imageBack"
						children={(field) => (
							<PhotoUploadCard
								id="imageBack"
								label="Back Photo (Ingredients & Barcode)"
								emptyPrompt="Add back photo"
								value={field.state.value}
								onChange={(next) => field.handleChange(next)}
								onPreview={() => setPreviewSide("back")}
								field={field}
							/>
						)}
					/>
				</div>
				<form.Subscribe
					selector={(state) => [
						state.values.imageFront,
						state.values.imageBack,
					]}
					children={([imageFront, imageBack]) => (
						<ProductPhotoPreviewDialog
							side={previewSide}
							onSelectSide={setPreviewSide}
							onClose={() => setPreviewSide(null)}
							imageFront={imageFront}
							imageBack={imageBack}
						/>
					)}
				/>
			</div>

			{!isAdmin && !showFullForm && (
				<div className="flex flex-col gap-3 pt-4">
					<form.Subscribe
						selector={(state) => state.isSubmitting}
						children={(isSubmitting) => (
							<Button type="submit" disabled={isSubmitting} className="w-full">
								{isSubmitting ? "Submitting Photos..." : "Submit Photos"}
							</Button>
						)}
					/>
					<Button
						type="button"
						variant="outline"
						onClick={() => setShowFullForm(true)}
						className="w-full"
					>
						Or fill out product details manually
					</Button>
				</div>
			)}

			{showFullForm && (
				<div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
					<h2 className="text-lg font-semibold border-b pb-2 pt-4">
						Product Details
					</h2>

					<form.Field
						name="barcode"
						children={(field) => (
							<div className="flex flex-col gap-y-2">
								<Label htmlFor={field.name}>Barcode</Label>
								<Input
									id={field.name}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(e) => field.handleChange(e.target.value)}
									placeholder="e.g. 5941234567890"
								/>
								<FieldInfo field={field} />
							</div>
						)}
					/>

					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<form.Field
							name="name"
							validators={{
								onChange: ({ value }) =>
									!value.trim() ? "Name is required" : undefined,
							}}
							children={(field) => {
								const hasError = shouldShowFieldError(field);
								return (
									<div className="flex flex-col gap-y-2">
										<Label htmlFor={field.name}>Product Name</Label>
										<Input
											id={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="e.g. Organic Almond Milk"
											aria-invalid={hasError}
											aria-describedby={
												hasError ? getFieldErrorId(field.name) : undefined
											}
										/>
										<FieldInfo field={field} />
									</div>
								);
							}}
						/>

						<form.Field
							name="brand"
							validators={{
								onChange: ({ value }) =>
									!value.trim() ? "Brand is required" : undefined,
							}}
							children={(field) => {
								const hasError = shouldShowFieldError(field);
								return (
									<div className="flex flex-col gap-y-2">
										<Label htmlFor={field.name}>Brand</Label>
										<Input
											id={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="e.g. Alpro"
											aria-invalid={hasError}
											aria-describedby={
												hasError ? getFieldErrorId(field.name) : undefined
											}
										/>
										<FieldInfo field={field} />
									</div>
								);
							}}
						/>
					</div>

					<form.Field
						name="categoryIds"
						validators={{
							onChange: ({ value }) =>
								value.length === 0
									? "At least one category is required"
									: undefined,
						}}
						children={(field) => {
							const mainCategories = categories.filter((c) => !c.parentId);
							const selectedMainCategoryId =
								field.state.value.find((id) =>
									mainCategories.some((mc) => mc.id === id),
								) || "";

							const availableSubCategories = selectedMainCategoryId
								? categories.filter(
										(c) => c.parentId === selectedMainCategoryId,
									)
								: [];

							const selectedSubCategories = field.state.value
								.filter((id) =>
									availableSubCategories.some((sc) => sc.id === id),
								)
								.map((id) => categories.find((c) => c.id === id))
								.filter(Boolean) as {
								id: string;
								name: string;
								parentId?: string | null;
								parentName?: string | null;
							}[];

							const handleMainCategoryChange = (newMainCategoryId: string) => {
								field.handleChange([newMainCategoryId]);
							};

							const handleSubCategoriesChange = (
								newSubCategoryIds: string[],
							) => {
								if (selectedMainCategoryId) {
									field.handleChange([
										selectedMainCategoryId,
										...newSubCategoryIds,
									]);
								} else {
									field.handleChange(newSubCategoryIds);
								}
							};

							const hasError = shouldShowFieldError(field);

							return (
								<div className="flex flex-col gap-y-4">
									<div className="flex flex-col gap-y-2">
										<div className="flex items-center justify-between">
											<Label htmlFor="main-category">Category</Label>
											<AddCategoryDialog
												trigger={
													<Button
														type="button"
														variant="ghost"
														size="sm"
														className="h-6 px-2 text-xs"
													>
														<Plus className="size-3 mr-1" /> Add New
													</Button>
												}
											/>
										</div>
										<Select
											value={selectedMainCategoryId}
											onValueChange={handleMainCategoryChange}
										>
											<SelectTrigger
												id="main-category"
												aria-invalid={hasError}
												aria-describedby={
													hasError ? getFieldErrorId(field.name) : undefined
												}
											>
												<SelectValue placeholder="Select a category" />
											</SelectTrigger>
											<SelectContent>
												{mainCategories.map((c) => (
													<SelectItem key={c.id} value={c.id}>
														{c.name}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>

									{selectedMainCategoryId &&
										availableSubCategories.length > 0 && (
											<div className="flex flex-col gap-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
												<Label>Subcategories</Label>
												<Combobox
													items={availableSubCategories}
													itemToStringValue={(c) => c.name}
													multiple
													value={selectedSubCategories}
													onValueChange={(newValues) => {
														handleSubCategoriesChange(
															newValues.map((v) => v.id),
														);
													}}
												>
													<ComboboxChips>
														<ComboboxValue>
															{selectedSubCategories.map((item) => (
																<ComboboxChip key={item.id}>
																	{item.name}
																</ComboboxChip>
															))}
														</ComboboxValue>
														<ComboboxChipsInput placeholder="Add subcategory..." />
													</ComboboxChips>
													<ComboboxContent>
														<ComboboxEmpty>
															No subcategories found.
														</ComboboxEmpty>
														<ComboboxList>
															{(item) => (
																<ComboboxItem key={item.id} value={item}>
																	{item.name}
																</ComboboxItem>
															)}
														</ComboboxList>
													</ComboboxContent>
												</Combobox>
											</div>
										)}
									<FieldInfo field={field} />
								</div>
							);
						}}
					/>

					{isAdmin && (
						<form.Field
							name="ingredientIds"
							children={(field) => {
								const selectedIngredients = field.state.value
									.map((id) => ingredients?.find((i) => i.id === id))
									.filter(Boolean) as { id: string; name: string }[];

								return (
									<div className="flex flex-col gap-y-2">
										<div className="flex items-center justify-between">
											<Label htmlFor={field.name}>Ingredients</Label>
											<AddIngredientDialog
												trigger={
													<Button
														type="button"
														variant="ghost"
														size="sm"
														className="h-6 px-2 text-xs"
													>
														<Plus className="size-3 mr-1" /> Add New
													</Button>
												}
											/>
										</div>
										<Combobox
											items={ingredients || []}
											itemToStringValue={(i) => i.name}
											multiple
											value={selectedIngredients}
											onValueChange={(newValues) => {
												field.handleChange(newValues.map((v) => v.id));
											}}
										>
											<ComboboxChips>
												<ComboboxValue>
													{selectedIngredients.map((item) => (
														<ComboboxChip key={item.id}>
															{item.name}
														</ComboboxChip>
													))}
												</ComboboxValue>
												<ComboboxChipsInput placeholder="Add mapped ingredient..." />
											</ComboboxChips>
											<ComboboxContent>
												<ComboboxEmpty>No ingredients found.</ComboboxEmpty>
												<ComboboxList>
													{(item) => (
														<ComboboxItem key={item.id} value={item}>
															{item.name}
														</ComboboxItem>
													)}
												</ComboboxList>
											</ComboboxContent>
										</Combobox>
										<FieldInfo field={field} />
									</div>
								);
							}}
						/>
					)}

					<form.Field
						name="rawIngredientsText"
						children={(field) => (
							<div className="flex flex-col gap-y-2">
								<Label htmlFor={field.name}>
									Raw Ingredients List (from label)
								</Label>
								<Textarea
									ref={textareaRef}
									id={field.name}
									value={field.state.value}
									onBlur={field.handleBlur}
									onSelect={isAdmin ? updateSelectionFromTextarea : undefined}
									onKeyUp={isAdmin ? updateSelectionFromTextarea : undefined}
									onMouseUp={isAdmin ? updateSelectionFromTextarea : undefined}
									onChange={(e) => {
										field.handleChange(e.target.value);
										if (isAdmin) {
											setSelectedLabelText("");
										}
									}}
									placeholder="e.g. Water, Almonds (2%), Calcium, Sea Salt..."
									className="min-h-24"
								/>
								<FieldInfo field={field} />
							</div>
						)}
					/>

					{isAdmin && (
						<form.Field
							name="highlightedAdditives"
							children={(field) => (
								<form.Subscribe
									selector={(state) => state.values.rawIngredientsText}
									children={(rawText) => {
										const markedAdditives = field.state.value;
										const isReviewed = markedAdditives !== null;
										const additiveList = markedAdditives ?? [];
										const hasSelection = Boolean(selectedLabelText.trim());
										const hasRawText = Boolean(rawText.trim());

										const handleMarkSelected = () => {
											const normalized =
												normalizeAdditivePhrase(selectedLabelText);
											if (!normalized) {
												toast.error(
													"Select an additive phrase in the raw label text first.",
												);
												return;
											}
											const next = mergeAdditivePhrase(
												additiveList,
												normalized,
											);
											field.handleChange(next);
											setSelectedLabelText("");
											if (next.length === additiveList.length) {
												toast.info(
													`"${normalized}" is already covered by a marked additive.`,
												);
											}
										};

										const handleAutoDetect = () => {
											const candidates = detectAdditiveCandidates(rawText);
											if (candidates.length === 0) {
												if (additiveList.length === 0) {
													field.handleChange([]);
													toast.info(
														"No common additives detected — marked as 0 additives.",
													);
												} else {
													toast.info(
														"No additional common additives detected.",
													);
												}
												return;
											}

											let next = additiveList;
											const beforeCount = next.length;
											for (const candidate of candidates) {
												next = mergeAdditivePhrase(next, candidate);
											}
											field.handleChange(next);
											const addedCount = next.length - beforeCount;
											if (addedCount > 0) {
												toast.success(
													`Detected ${candidates.length} additive ${candidates.length === 1 ? "phrase" : "phrases"} (${addedCount} added).`,
												);
											} else {
												toast.info(
													"All detected additives are already marked.",
												);
											}
										};

										const handleConfirmZero = () => {
											field.handleChange([]);
										};

										const handleRemovePhrase = (phraseToRemove: string) => {
											field.handleChange(
												additiveList.filter((item) => item !== phraseToRemove),
											);
										};

										return (
											<div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
												<div className="flex flex-wrap items-center justify-between gap-2">
													<div className="flex items-center gap-2">
														<Highlighter
															className="w-4 h-4 text-amber-700 dark:text-amber-300"
															aria-hidden="true"
														/>
														<span className="text-sm font-semibold">
															Marked Additives on Label
														</span>
													</div>

													{!isReviewed ? (
														<Badge
															variant="outline"
															className="border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300"
														>
															<AlertTriangle aria-hidden="true" />
															<span>Not reviewed</span>
														</Badge>
													) : additiveList.length === 0 ? (
														<Badge
															variant="outline"
															className="border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
														>
															<CheckCircle2 aria-hidden="true" />
															<span>0 additives confirmed</span>
														</Badge>
													) : (
														<Badge
															variant="outline"
															className="border-amber-400 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-semibold"
														>
															<Highlighter aria-hidden="true" />
															<span>{additiveList.length} marked</span>
														</Badge>
													)}
												</div>

												<p className="text-xs text-muted-foreground">
													Highlight an additive in the raw label text above and
													click &lsquo;Mark selected as additive&rsquo;, or run
													Auto-detect and adjust.
												</p>

												<div className="flex flex-wrap items-center gap-2">
													<Button
														type="button"
														variant="secondary"
														size="sm"
														disabled={!hasSelection}
														onClick={handleMarkSelected}
													>
														<Highlighter
															className="size-3.5"
															aria-hidden="true"
														/>
														<span>Mark selected as additive</span>
													</Button>

													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={!hasRawText}
														onClick={handleAutoDetect}
													>
														<Sparkles className="size-3.5" aria-hidden="true" />
														<span>Auto-detect additives</span>
													</Button>

													{(markedAdditives === null ||
														additiveList.length > 0) && (
														<Button
															type="button"
															variant="ghost"
															size="sm"
															onClick={handleConfirmZero}
														>
															<CheckCircle2
																className="size-3.5"
																aria-hidden="true"
															/>
															<span>
																{markedAdditives === null
																	? "Confirm 0 additives"
																	: "Clear all (0 additives)"}
															</span>
														</Button>
													)}
												</div>

												{additiveList.length > 0 && (
													<div className="flex flex-wrap gap-1.5 pt-1">
														{additiveList.map((phrase) => {
															const foundInText =
																!hasRawText ||
																isPhraseFoundInText(rawText, phrase);

															return (
																<Badge
																	key={phrase}
																	variant="outline"
																	className={
																		foundInText
																			? "gap-1.5 border-warning-border/75 bg-warning/90 px-2.5 py-1 text-xs font-semibold text-warning-foreground"
																			: "gap-1.5 border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-1 text-xs font-semibold text-rose-800 dark:text-rose-200"
																	}
																>
																	{!foundInText && (
																		<AlertTriangle
																			className="size-3.5 shrink-0"
																			aria-hidden="true"
																		/>
																	)}
																	<span>{phrase}</span>
																	{!foundInText && (
																		<span className="text-[11px] font-medium opacity-85">
																			(not in label text)
																		</span>
																	)}
																	<Button
																		type="button"
																		variant="ghost"
																		size="icon-xs"
																		onClick={() => handleRemovePhrase(phrase)}
																		aria-label={`Remove ${phrase}`}
																		className="ml-0.5 size-4 p-0 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
																	>
																		<X className="size-3" aria-hidden="true" />
																	</Button>
																</Badge>
															);
														})}
													</div>
												)}

												{hasRawText && isReviewed && (
													<div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
														<p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
															Live Label Preview
														</p>
														<HighlightedIngredientsText
															text={rawText}
															highlightedAdditives={additiveList}
															className="text-xs sm:text-sm leading-relaxed text-foreground"
														/>
													</div>
												)}
											</div>
										);
									}}
								/>
							)}
						/>
					)}

					{isAdmin && (
						<form.Field
							name="storeIds"
							validators={{
								onChange: ({ value }) =>
									!value || value.length === 0
										? "At least one store is required"
										: undefined,
							}}
							children={(field) => {
								const selectedStores = field.state.value
									.map((id) => stores?.find((s) => s.id === id))
									.filter(Boolean) as { id: string; name: string }[];
								const hasError = shouldShowFieldError(field);

								return (
									<div className="flex flex-col gap-y-2">
										<div className="flex items-center justify-between">
											<Label htmlFor="storeIds-input">
												Available At (Stores){" "}
												<span className="text-red-500">*</span>
											</Label>
											<AddStoreDialog
												trigger={
													<Button
														type="button"
														variant="ghost"
														size="sm"
														className="h-6 px-2 text-xs"
													>
														<Plus className="size-3 mr-1" /> Add New
													</Button>
												}
											/>
										</div>
										<Combobox
											items={stores || []}
											itemToStringValue={(s) => s.name}
											multiple
											value={selectedStores}
											onValueChange={(newValues) => {
												field.handleChange(newValues.map((v) => v.id));
											}}
										>
											<ComboboxChips>
												<ComboboxValue>
													{selectedStores.map((item) => (
														<ComboboxChip key={item.id}>
															{item.name}
														</ComboboxChip>
													))}
												</ComboboxValue>
												<ComboboxChipsInput
													id="storeIds-input"
													placeholder="Add store..."
													aria-invalid={hasError}
													aria-describedby={
														hasError ? getFieldErrorId(field.name) : undefined
													}
												/>
											</ComboboxChips>
											<ComboboxContent>
												<ComboboxEmpty>No stores found.</ComboboxEmpty>
												<ComboboxList>
													{(item) => (
														<ComboboxItem key={item.id} value={item}>
															{item.name}
														</ComboboxItem>
													)}
												</ComboboxList>
											</ComboboxContent>
										</Combobox>
										<FieldInfo field={field} />
									</div>
								);
							}}
						/>
					)}

					{isAdmin && (
						<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
							<form.Field
								name="score"
								children={(field) => (
									<div className="flex flex-col gap-y-2">
										<Label htmlFor={field.name}>PickItWell Score</Label>
										<Select
											value={field.state.value}
											onValueChange={(
												value: "gold" | "silver" | "bronze" | "none",
											) => field.handleChange(value)}
										>
											<SelectTrigger id={field.name}>
												<SelectValue placeholder="Select a score" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="none">None</SelectItem>
												<SelectItem value="gold">Gold</SelectItem>
												<SelectItem value="silver">Silver</SelectItem>
												<SelectItem value="bronze">Bronze</SelectItem>
											</SelectContent>
										</Select>
										<form.Subscribe
											selector={(state) => state.values.highlightedAdditives}
											children={(highlightedAdditives) => {
												if (highlightedAdditives === null) return null;
												const count = highlightedAdditives.length;
												const suggested = suggestScoreFromAdditivesCount(count);
												const suggestedLabel =
													suggested.charAt(0).toUpperCase() +
													suggested.slice(1);

												if (field.state.value === suggested) {
													return (
														<p className="text-xs text-muted-foreground">
															Matches {count} marked{" "}
															{count === 1 ? "additive" : "additives"} (
															{suggestedLabel}).
														</p>
													);
												}

												return (
													<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">
														<span>
															{count} marked{" "}
															{count === 1 ? "additive" : "additives"} &rarr;
															Suggested: <strong>{suggestedLabel}</strong>
														</span>
														<Button
															type="button"
															variant="outline"
															size="sm"
															onClick={() => field.handleChange(suggested)}
															className="h-6 px-2 text-xs font-semibold border-amber-400/80 dark:border-amber-700 bg-white dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-amber-900/50"
														>
															Apply
														</Button>
													</div>
												);
											}}
										/>
										<FieldInfo field={field} />
									</div>
								)}
							/>

							<form.Field
								name="status"
								children={(field) => (
									<div className="flex flex-col gap-y-2">
										<Label htmlFor={field.name}>Status</Label>
										<Select
											value={field.state.value}
											onValueChange={(
												value: "pending_review" | "approved" | "rejected",
											) => field.handleChange(value)}
										>
											<SelectTrigger>
												<SelectValue placeholder="Select a status" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="pending_review">
													Pending Review
												</SelectItem>
												<SelectItem value="approved">Approved</SelectItem>
												<SelectItem value="rejected">Rejected</SelectItem>
											</SelectContent>
										</Select>
										<FieldInfo field={field} />
									</div>
								)}
							/>
						</div>
					)}

					<div className="pt-4">
						<form.Subscribe
							selector={(state) => state.isSubmitting}
							children={(isSubmitting) => (
								<Button
									type="submit"
									disabled={isSubmitting}
									className="w-full"
								>
									{isSubmitting ? "Saving Product..." : "Save Product"}
								</Button>
							)}
						/>
					</div>
				</div>
			)}
		</form>
	);
}
