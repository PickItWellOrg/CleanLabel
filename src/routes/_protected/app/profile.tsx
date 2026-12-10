import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	useRouteContext,
	useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
	AlertTriangle,
	ArrowUpRight,
	Award,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Download,
	Heart,
	Info,
	LogOut,
	MessageCircle,
	Package,
	Pencil,
	Plus,
	ShieldAlert,
	Smartphone,
	Store,
	Trash2,
	Users,
	X,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { ProductCard } from "#/components/home/product-card";
import { LanguageSwitcher } from "#/components/language-switcher";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card } from "#/components/ui/card";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "#/components/ui/command";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "#/components/ui/empty";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { ScoreBadge } from "#/components/ui/score-badge";
import { Skeleton } from "#/components/ui/skeleton";
import { FacebookIcon, InstagramIcon } from "#/components/ui/social-icons";
import { authClient } from "#/lib/auth-client";
import { getLocalizedAuthError } from "#/lib/i18n";
import { usePwaInstall } from "#/lib/pwa-install";
import { buildSeoHead } from "#/lib/seo";
import { cn } from "#/lib/utils";
import { m } from "#/paraglide/messages.js";
import { ingredientsQueryOptions } from "#/queries/ingredient-queries";
import {
	userAccountInfoQueryOptions,
	userExcludedIngredientsQueryOptions,
	userFavoriteProductsQueryOptions,
} from "#/queries/profile-queries";
import { toggleExcludedIngredient } from "#/server/profile-functions";

export const Route = createFileRoute("/_protected/app/profile")({
	head: () =>
		buildSeoHead({
			title: m.app_profile_meta_title(),
			noindex: true,
		}),
	component: ProfilePage,
});

type SessionUserProfile = {
	id?: string;
	name?: string | null;
	email?: string | null;
	image?: string | null;
	role?: string | null;
	firstName?: string | null;
	lastName?: string | null;
	hasCompletedOnboarding?: boolean;
};

type SampleFavoriteProduct = {
	id: string;
	name: string;
	brand: string;
	score: "gold" | "silver" | "bronze";
	storeName: string;
};

function getSampleFavorites(): SampleFavoriteProduct[] {
	return [
		{
			id: "sample-1",
			name: m.profile_sample1_name(),
			brand: "BioNature",
			score: "gold",
			storeName: "Mega Image",
		},
		{
			id: "sample-2",
			name: m.profile_sample2_name(),
			brand: "Olympus",
			score: "gold",
			storeName: "Kaufland",
		},
		{
			id: "sample-3",
			name: m.profile_sample3_name(),
			brand: "NordicBake",
			score: "silver",
			storeName: "Lidl",
		},
	];
}

function getCommunityLinks() {
	return [
		{
			id: "instagram",
			label: "Instagram",
			description: m.profile_community_instagram_desc(),
			href: "https://www.instagram.com/pickitwell",
			Icon: InstagramIcon,
			iconStyle:
				"bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/50",
			badge: null,
		},
		{
			id: "fb-group",
			label: m.profile_community_fb_group_title(),
			description: m.profile_community_fb_group_desc(),
			href: "https://www.facebook.com/groups/773704136519369",
			Icon: Users,
			iconStyle:
				"bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/50",
			badge: null,
		},
		{
			id: "fb-page",
			label: m.profile_community_fb_page_title(),
			description: m.profile_community_fb_page_desc(),
			href: "https://www.facebook.com/profile.php?id=61595898309388",
			Icon: FacebookIcon,
			iconStyle:
				"bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/50",
			badge: null,
		},
	] as const;
}

function getInitials(displayName: string, email?: string | null): string {
	const cleaned = displayName.trim();
	if (cleaned) {
		const parts = cleaned.split(/\s+/).filter(Boolean);
		if (parts.length >= 2) {
			return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
		}
		if (parts[0]) {
			return parts[0].slice(0, 2).toUpperCase();
		}
	}
	if (email) {
		return email.slice(0, 2).toUpperCase();
	}
	return "PW";
}

function ProfilePage() {
	const { session } = useRouteContext({ from: "/_protected" });
	const queryClient = useQueryClient();
	const router = useRouter();
	const { canInstall, isInstalling, triggerInstall } = usePwaInstall();
	const user = session.user as SessionUserProfile;

	const [isIngredientPickerOpen, setIsIngredientPickerOpen] = useState(false);
	const [isEditNameOpen, setIsEditNameOpen] = useState(false);
	const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
	const [isSavingName, setIsSavingName] = useState(false);
	const [isLoggingOut, setIsLoggingOut] = useState(false);
	const [deletePassword, setDeletePassword] = useState("");
	const [deleteError, setDeleteError] = useState<string | null>(null);
	const [isDeletingAccount, setIsDeletingAccount] = useState(false);
	const [requiresFreshSession, setRequiresFreshSession] = useState(false);

	const [draftFirstName, setDraftFirstName] = useState("");
	const [draftLastName, setDraftLastName] = useState("");

	const firstNameInputId = useId();
	const lastNameInputId = useId();
	const deletePasswordInputId = useId();
	const favoritesTrackRef = useRef<HTMLDivElement>(null);

	const scrollFavoritesBy = (direction: "prev" | "next") => {
		const track = favoritesTrackRef.current;
		if (!track) return;
		const step = Math.max(track.clientWidth * 0.75, 240);
		track.scrollBy({ left: direction === "next" ? step : -step });
	};

	const { data: excludedIngredients, refetch: refetchExcluded } = useQuery(
		userExcludedIngredientsQueryOptions(),
	);

	const { data: favoriteProducts, isPending: isFavoritesPending } = useQuery(
		userFavoriteProductsQueryOptions(),
	);

	const { data: allIngredients } = useQuery(
		ingredientsQueryOptions({
			pageIndex: 0,
			pageSize: 1000,
		}),
	);

	const { data: accountInfo } = useQuery({
		...userAccountInfoQueryOptions(),
		enabled: user.role !== "admin",
	});

	const toggleIngredientFn = useServerFn(toggleExcludedIngredient);

	const email = user.email ?? "";
	const firstLast = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
	const emailPrefix = email.split("@")[0]?.trim().toLowerCase() ?? "";
	const rawName = user.name?.trim() ?? "";
	const hasCustomUserName =
		rawName.length > 0 && rawName.toLowerCase() !== emailPrefix;
	const displayName = firstLast || (hasCustomUserName ? rawName : "");
	const hasDisplayName = displayName.length > 0;
	const initials = getInitials(displayName, email);
	const isAdmin = user.role === "admin";

	const availableIngredients =
		allIngredients?.data.filter(
			(ing) => !excludedIngredients?.some((ex) => ex.id === ing.id),
		) || [];

	const favoritesCount = favoriteProducts?.length ?? 0;
	const excludedCount = excludedIngredients?.length ?? 0;

	const sampleFavorites = getSampleFavorites();
	const communityLinks = getCommunityLinks();

	const handleOpenEditName = () => {
		if (user.firstName || user.lastName) {
			setDraftFirstName(user.firstName ?? "");
			setDraftLastName(user.lastName ?? "");
		} else if (hasDisplayName) {
			const parts = displayName.split(/\s+/);
			setDraftFirstName(parts[0] ?? "");
			setDraftLastName(parts.slice(1).join(" "));
		} else {
			setDraftFirstName("");
			setDraftLastName("");
		}
		setIsEditNameOpen(true);
	};

	const handleSaveName = async (e: React.FormEvent) => {
		e.preventDefault();
		if (isSavingName) return;
		const first = draftFirstName.trim();
		const last = draftLastName.trim();
		if (!first) {
			toast.error(m.profile_toast_first_name_required());
			return;
		}
		setIsSavingName(true);
		try {
			const fullName = [first, last].filter(Boolean).join(" ");
			const { error } = await authClient.updateUser({
				name: fullName,
				firstName: first,
				lastName: last,
				hasCompletedOnboarding: true,
			});
			if (error) {
				toast.error(
					getLocalizedAuthError(error, m.profile_toast_name_update_failed()),
				);
				return;
			}
			await queryClient.invalidateQueries({ queryKey: ["session"] });
			await router.invalidate();
			setIsEditNameOpen(false);
			toast.success(m.profile_toast_name_updated());
		} catch {
			toast.error(m.profile_toast_name_update_failed());
		} finally {
			setIsSavingName(false);
		}
	};

	const handleSelectIngredient = async (ingredientId: string) => {
		setIsIngredientPickerOpen(false);
		try {
			await toggleIngredientFn({ data: { ingredientId } });
			toast.success(m.profile_toast_excluded_added());
			refetchExcluded();
		} catch {
			toast.error(m.profile_toast_excluded_add_failed());
		}
	};

	const handleRemoveIngredient = async (ingredientId: string) => {
		try {
			await toggleIngredientFn({ data: { ingredientId } });
			toast.success(m.profile_toast_excluded_removed());
			refetchExcluded();
		} catch {
			toast.error(m.profile_toast_excluded_remove_failed());
		}
	};

	const handleLogout = async () => {
		if (isLoggingOut) return;
		setIsLoggingOut(true);
		try {
			const result = await authClient.signOut();
			if (result?.error) {
				toast.error(
					getLocalizedAuthError(result.error, m.profile_toast_logout_failed()),
				);
				setIsLoggingOut(false);
				return;
			}
			queryClient.clear();
			window.location.assign("/login");
		} catch {
			toast.error(m.profile_toast_logout_failed());
			setIsLoggingOut(false);
		}
	};

	const handleDeleteDialogOpenChange = (open: boolean) => {
		if (isDeletingAccount) return;
		setIsDeleteDialogOpen(open);
		if (!open) {
			setDeletePassword("");
			setDeleteError(null);
			setRequiresFreshSession(false);
		}
	};

	const handleConfirmDeleteAccount = async () => {
		if (isDeletingAccount) return;
		setDeleteError(null);

		if (accountInfo?.hasPassword && !deletePassword.trim()) {
			setDeleteError(m.profile_delete_password_required());
			return;
		}

		setIsDeletingAccount(true);
		try {
			const result = await authClient.deleteUser(
				accountInfo?.hasPassword ? { password: deletePassword } : undefined,
			);
			if (result?.error) {
				const code = result.error.code?.toUpperCase();
				if (code === "SESSION_EXPIRED") {
					setRequiresFreshSession(true);
					setDeleteError(m.auth_error_session_expired());
				} else {
					const message = getLocalizedAuthError(
						result.error,
						m.profile_toast_delete_failed(),
					);
					setDeleteError(message);
					toast.error(message);
				}
				setIsDeletingAccount(false);
				return;
			}

			queryClient.clear();
			toast.success(m.profile_toast_delete_success());
			window.location.assign("/");
		} catch {
			const fallback = m.profile_toast_delete_failed();
			setDeleteError(fallback);
			toast.error(fallback);
			setIsDeletingAccount(false);
		}
	};

	const handleReauthenticateForDelete = async () => {
		setIsDeletingAccount(true);
		try {
			await authClient.signOut();
		} finally {
			queryClient.clear();
			window.location.assign(
				`/login?redirect=${encodeURIComponent("/app/profile")}`,
			);
		}
	};

	return (
		<div className="bg-[#FAF8F5] dark:bg-[#0E1612] pb-8">
			{/* Deep Botanical Forest Hero Header */}
			<section className="relative overflow-hidden bg-[#1B4332] text-[#FBF4E6] rounded-b-[1.75rem] md:rounded-b-[2.25rem] shadow-[0_12px_32px_rgba(27,67,50,0.16)]">
				<div
					className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(251,244,230,0.12),transparent_58%)]"
					aria-hidden="true"
				/>

				<div className="relative z-10 max-w-5xl mx-auto px-4 md:px-6 pt-8 pb-7 md:pt-10 md:pb-9">
					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
						{/* Avatar + Name + Email */}
						<div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
							<Avatar className="size-15 sm:size-17 border-2 border-[#FCE8C6]/35 shadow-md shrink-0">
								{user.image && (
									<AvatarImage
										src={user.image}
										alt={displayName || email}
										className="object-cover"
									/>
								)}
								<AvatarFallback
									aria-hidden="true"
									className="bg-[#FCE8C6] text-[#1B4332] font-extrabold text-xl sm:text-2xl tracking-tight"
								>
									{initials}
								</AvatarFallback>
							</Avatar>

							<div className="min-w-0 flex-1">
								<div className="flex items-center gap-2 flex-wrap">
									<h1
										className={cn(
											"font-extrabold tracking-tight leading-tight text-[#FCE8C6] truncate",
											hasDisplayName
												? "text-2xl sm:text-3xl"
												: "text-xl sm:text-2xl",
										)}
									>
										{hasDisplayName ? displayName : email}
									</h1>

									<Button
										type="button"
										variant="ghost"
										size="xs"
										onClick={handleOpenEditName}
										aria-label={
											hasDisplayName
												? m.profile_edit_name_aria()
												: m.profile_add_name_aria()
										}
										className="h-auto rounded-full bg-[#FBF4E6]/12 hover:bg-[#FBF4E6]/22 border border-[#FBF4E6]/20 px-2.5 py-1 text-[11px] font-semibold text-[#FCE8C6] hover:text-[#FCE8C6] shrink-0 focus-visible:ring-2 focus-visible:ring-[#FCE8C6]"
									>
										<Pencil className="size-3" aria-hidden="true" />
										<span>
											{hasDisplayName
												? m.profile_edit_btn()
												: m.profile_add_name_btn()}
										</span>
									</Button>
								</div>

								{hasDisplayName && (
									<p className="mt-1 text-xs sm:text-sm text-[#FCE8C6]/80 font-medium truncate">
										{email}
									</p>
								)}
							</div>
						</div>

						{/* Admin shortcut when applicable */}
						<div className="flex items-center gap-2.5 self-start sm:self-center">
							{isAdmin && (
								<Button
									asChild
									className="h-auto min-h-9 gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FCE8C6] text-[#1B4332] text-xs font-bold shadow-xs hover:bg-[#F7DDA9] hover:text-[#1B4332] focus-visible:ring-[#FCE8C6]"
								>
									<Link to="/admin/all-products">
										<span>{m.profile_admin_panel()}</span>
										<ChevronRight className="size-3.5" aria-hidden="true" />
									</Link>
								</Button>
							)}
						</div>
					</div>

					{/* Compact Profile Summary Pills */}
					<div className="mt-5 flex flex-wrap items-center gap-2.5">
						<Button
							asChild
							variant="ghost"
							className="h-auto gap-2 rounded-full bg-[#FBF4E6]/12 hover:bg-[#FBF4E6]/20 border border-[#FBF4E6]/20 px-3.5 py-1.5 text-xs font-semibold text-[#FCE8C6] hover:text-[#FCE8C6]"
						>
							<Link to="/app/favorites">
								<Heart
									className="size-3.5 fill-rose-400 text-rose-300"
									aria-hidden="true"
								/>
								<span className="tabular-nums">
									{m.profile_favorites_pill({ count: favoritesCount })}
								</span>
							</Link>
						</Button>

						<Button
							asChild
							variant="ghost"
							className="h-auto gap-2 rounded-full bg-[#FBF4E6]/12 hover:bg-[#FBF4E6]/20 border border-[#FBF4E6]/20 px-3.5 py-1.5 text-xs font-semibold text-[#FCE8C6] hover:text-[#FCE8C6]"
						>
							<a href="#excluded-ingredients">
								<ShieldAlert
									className="size-3.5 text-[#FCE8C6]"
									aria-hidden="true"
								/>
								<span className="tabular-nums">
									{m.profile_excluded_pill({ count: excludedCount })}
								</span>
							</a>
						</Button>
					</div>
				</div>
			</section>

			{/* Main Profile Content */}
			<main className="flex flex-col max-w-5xl mx-auto px-4 md:px-6 pt-6 md:pt-9 gap-y-7 md:gap-y-8">
				{/* 1. Favorites Section */}
				<section aria-labelledby="profile-favorites-heading">
					<div className="flex items-center justify-between gap-3 mb-4">
						<div className="flex items-center gap-2.5 min-w-0">
							<h2
								id="profile-favorites-heading"
								className="text-xl md:text-2xl font-bold tracking-tight text-[#1B3328] dark:text-[#FBF4E6]"
							>
								{m.profile_my_favorites()}
							</h2>
							{favoritesCount > 0 ? (
								<Badge
									variant="secondary"
									className="rounded-full bg-[#E3EDE7] dark:bg-[#1E3A2C] text-[#1B4332] dark:text-[#CBE3D4] px-2.5 py-0.5 text-xs font-semibold tabular-nums"
								>
									{favoritesCount}
								</Badge>
							) : (
								!isFavoritesPending && (
									<Badge
										variant="outline"
										className="rounded-full bg-[#FEF3C7] dark:bg-amber-950/70 text-[#92400E] dark:text-amber-200 border-[#F59E0B]/30 px-2.5 py-0.5 text-[11px] font-semibold"
									>
										{m.profile_sample_preview()}
									</Badge>
								)
							)}
						</div>

						<div className="flex items-center gap-2 shrink-0">
							<div className="hidden md:flex items-center gap-1">
								<Button
									type="button"
									variant="outline"
									size="icon-sm"
									onClick={() => scrollFavoritesBy("prev")}
									aria-label={m.profile_scroll_left()}
									className="rounded-full bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] text-[#5C665E] dark:text-[#9AA89E] hover:text-[#1B4332] dark:hover:text-[#FCE8C6] hover:border-[#C9B382] hover:bg-white dark:hover:bg-[#16221C] shadow-none touch-manipulation focus-visible:ring-[#1B4332]"
								>
									<ChevronLeft className="w-4 h-4" aria-hidden="true" />
								</Button>
								<Button
									type="button"
									variant="outline"
									size="icon-sm"
									onClick={() => scrollFavoritesBy("next")}
									aria-label={m.profile_scroll_right()}
									className="rounded-full bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] text-[#5C665E] dark:text-[#9AA89E] hover:text-[#1B4332] dark:hover:text-[#FCE8C6] hover:border-[#C9B382] hover:bg-white dark:hover:bg-[#16221C] shadow-none touch-manipulation focus-visible:ring-[#1B4332]"
								>
									<ChevronRight className="w-4 h-4" aria-hidden="true" />
								</Button>
							</div>

							<Link
								to="/app/favorites"
								className="text-sm font-semibold text-[#2D5A44] hover:text-[#1B4332] dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors shrink-0"
							>
								{m.common_see_all()}
							</Link>
						</div>
					</div>

					{isFavoritesPending ? (
						<div className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-2 md:mx-0 md:px-0 md:pb-1">
							{["sk-1", "sk-2", "sk-3", "sk-4", "sk-5"].map((key) => (
								<div
									key={key}
									className="w-[45vw] min-w-41.5 max-w-51.25 md:w-48 lg:w-52 md:min-w-0 md:max-w-none shrink-0"
								>
									<Skeleton className="aspect-4/5 rounded-2xl" />
								</div>
							))}
						</div>
					) : favoriteProducts && favoriteProducts.length > 0 ? (
						<div
							ref={favoritesTrackRef}
							className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-4 px-4 scroll-px-4 pb-2 snap-x snap-proximity motion-safe:scroll-smooth touch-pan-x md:mx-0 md:px-0 md:scroll-px-0 md:pb-1 md:gap-4"
						>
							{favoriteProducts.map((product) => (
								<div
									key={product.id}
									className="w-[45vw] min-w-41.5 max-w-51.25 md:w-48 lg:w-52 md:min-w-0 md:max-w-none shrink-0 snap-start"
								>
									<ProductCard product={product} />
								</div>
							))}
							<div className="w-0.5 shrink-0 md:hidden" aria-hidden="true" />
						</div>
					) : (
						<div className="space-y-3">
							<div
								ref={favoritesTrackRef}
								className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-4 px-4 scroll-px-4 pb-2 snap-x snap-proximity motion-safe:scroll-smooth touch-pan-x md:mx-0 md:px-0 md:scroll-px-0 md:pb-1 md:gap-4"
							>
								{sampleFavorites.map((item) => (
									<Card
										asChild
										key={item.id}
										className="w-[45vw] min-w-41.5 max-w-51.25 md:w-48 lg:w-52 md:min-w-0 md:max-w-none shrink-0 snap-start py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_8px_rgba(27,67,50,0.03)] overflow-hidden"
									>
										<article>
											<div className="relative aspect-square w-full bg-[#F5F1E8] dark:bg-[#1A2821] flex items-center justify-center border-b border-[#F5F1E8] dark:border-[#24362D]/80">
												<div className="absolute top-2.5 left-2.5">
													<ScoreBadge
														score={item.score}
														size="sm"
														className="drop-shadow-sm"
													/>
												</div>
												<span
													aria-hidden="true"
													className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 dark:bg-[#16221C]/90 border border-[#EAE4D7]/80 dark:border-[#2C4035] flex items-center justify-center shadow-sm"
												>
													<Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
												</span>
												<div className="text-[#9AA09A] dark:text-slate-500 flex flex-col items-center gap-1.5">
													<Package
														className="w-8 h-8 opacity-55"
														strokeWidth={1.5}
														aria-hidden="true"
													/>
													<span className="text-[11px] font-medium">
														{item.brand}
													</span>
												</div>
											</div>
											<div className="p-3.5 pt-3 flex-1 flex flex-col gap-2">
												<h3 className="text-[15px] font-bold text-[#1B3328] dark:text-[#EDF2EE] line-clamp-2 leading-snug">
													{item.name}
												</h3>
												<div className="mt-auto pt-0.5">
													<Badge
														variant="outline"
														className="gap-1.5 max-w-full rounded-full bg-[#F6F3EB] dark:bg-[#1E2C25] text-[#243B30] dark:text-[#CBE3D4] px-2 py-0.5 text-[11px] font-semibold border-[#EAE4D7] dark:border-[#2B3D33]"
													>
														<Store
															className="size-3 text-[#687069] dark:text-[#9AA89E] shrink-0"
															aria-hidden="true"
														/>
														<span className="truncate">{item.storeName}</span>
													</Badge>
												</div>
											</div>
										</article>
									</Card>
								))}
								<div className="w-0.5 shrink-0 md:hidden" aria-hidden="true" />
							</div>

							<Card className="py-3 px-4 gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-[#F3EFE6]/70 dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-none">
								<p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#9AA89E]">
									{m.profile_no_real_favorites()}
								</p>
								<Button
									asChild
									className="h-auto gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-full bg-[#1B4332] text-[#FCE8C6] text-xs font-bold hover:bg-[#245540] shrink-0"
								>
									<Link to="/app/search">
										<span>{m.profile_browse_products()}</span>
										<ChevronRight className="size-3.5" aria-hidden="true" />
									</Link>
								</Button>
							</Card>
						</div>
					)}
				</section>

				{/* Responsive 2-column layout on desktop, clean stack on mobile */}
				<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
					{/* 2. Excluded Ingredients Section */}
					<Card
						asChild
						className="lg:col-span-7 py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)] overflow-hidden"
					>
						<section
							id="excluded-ingredients"
							aria-labelledby="excluded-ingredients-heading"
						>
							<div className="p-4 sm:p-5 border-b border-[#F0EAE0] dark:border-[#22332A]">
								<div className="flex items-start justify-between gap-3">
									<div className="flex items-start gap-3 min-w-0">
										<div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
											<ShieldAlert className="w-5 h-5" aria-hidden="true" />
										</div>
										<div className="min-w-0">
											<div className="flex items-center gap-2 flex-wrap">
												<h2
													id="excluded-ingredients-heading"
													className="text-lg font-bold tracking-tight text-[#1B3328] dark:text-[#FBF4E6]"
												>
													{m.profile_excluded_title()}
												</h2>
												<Badge
													variant="secondary"
													className="rounded-full bg-[#E3EDE7] dark:bg-[#1E3A2C] text-[#1B4332] dark:text-[#CBE3D4] px-2 py-0.5 text-[11px] font-semibold tabular-nums"
												>
													{m.profile_excluded_active({ count: excludedCount })}
												</Badge>
											</div>
											<p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#9AA89E] mt-0.5">
												{m.profile_excluded_subtitle()}
											</p>
										</div>
									</div>
								</div>

								{/* Searchable Popover + Command Ingredient Picker */}
								<div className="mt-4">
									<Popover
										open={isIngredientPickerOpen}
										onOpenChange={setIsIngredientPickerOpen}
									>
										<PopoverTrigger asChild>
											<Button
												type="button"
												variant="outline"
												className="w-full h-auto min-h-11 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] dark:bg-[#121D17] border-[#EAE4D7] dark:border-[#2B3D33] hover:border-[#2D5A44] dark:hover:border-[#3D6E54] hover:bg-[#FAF8F5] dark:hover:bg-[#121D17] justify-between gap-2 text-sm text-left font-normal whitespace-normal shadow-none focus-visible:ring-[#1B4332]"
											>
												<span className="flex items-center gap-2 text-[#5C665E] dark:text-[#9AA89E] font-medium truncate">
													<Plus
														className="size-4 text-[#1B4332] dark:text-[#CBE3D4] shrink-0"
														aria-hidden="true"
													/>
													<span>{m.profile_excluded_picker_btn()}</span>
												</span>
												<ChevronDown
													className="size-4 text-[#7D857E] shrink-0"
													aria-hidden="true"
												/>
											</Button>
										</PopoverTrigger>
										<PopoverContent
											align="start"
											sideOffset={6}
											className="w-[var(--radix-popover-trigger-width)] p-0 rounded-2xl border border-[#EAE4D7] dark:border-[#24362D] bg-white dark:bg-[#16221C] shadow-xl overflow-hidden"
										>
											<Command className="bg-transparent">
												<CommandInput
													placeholder={m.profile_excluded_search_placeholder()}
												/>
												<CommandList className="max-h-60">
													<CommandEmpty>
														{m.profile_excluded_empty_search()}
													</CommandEmpty>
													<CommandGroup>
														{availableIngredients.map((ingredient) => (
															<CommandItem
																key={ingredient.id}
																value={ingredient.name}
																onSelect={() =>
																	handleSelectIngredient(ingredient.id)
																}
																className="min-h-10 px-3 py-2 text-sm capitalize text-[#1B3328] dark:text-[#EDF2EE] cursor-pointer"
															>
																<Plus
																	className="w-3.5 h-3.5 text-[#2D5A44] dark:text-emerald-400"
																	aria-hidden="true"
																/>
																<span>{ingredient.name}</span>
															</CommandItem>
														))}
													</CommandGroup>
												</CommandList>
											</Command>
										</PopoverContent>
									</Popover>
								</div>
							</div>

							{/* Active Exclusions Chips */}
							<div className="p-4 sm:p-5 bg-[#FAF8F5]/65 dark:bg-[#121D17]/60">
								{excludedIngredients && excludedIngredients.length > 0 ? (
									<ul className="flex flex-wrap gap-2">
										{excludedIngredients.map((ingredient) => (
											<li key={ingredient.id}>
												<Badge
													variant="outline"
													className="gap-1.5 min-h-9 rounded-full bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#2A3D33] pl-3.5 pr-1.5 py-1 text-[13px] font-semibold text-[#1B3328] dark:text-[#EDF2EE] shadow-[0_1px_2px_rgba(27,67,50,0.03)]"
												>
													<span className="capitalize">{ingredient.name}</span>
													<Button
														type="button"
														variant="ghost"
														size="icon-xs"
														onClick={() =>
															handleRemoveIngredient(ingredient.id)
														}
														aria-label={m.profile_excluded_remove_aria({
															name: ingredient.name,
														})}
														className="rounded-full text-[#7D857E] hover:text-rose-700 hover:bg-rose-50 dark:hover:text-rose-300 dark:hover:bg-rose-950/50"
													>
														<X className="size-3.5" aria-hidden="true" />
													</Button>
												</Badge>
											</li>
										))}
									</ul>
								) : (
									<Empty className="py-6 px-3 md:py-6 gap-0 rounded-xl border border-dashed border-[#DCD4C3] dark:border-[#2A3D33] bg-white/60 dark:bg-[#16221C]/40">
										<EmptyHeader className="gap-1">
											<EmptyTitle className="text-sm font-semibold text-[#1B3328] dark:text-[#EDF2EE] tracking-normal">
												{m.profile_excluded_empty_title()}
											</EmptyTitle>
											<EmptyDescription className="text-xs text-[#5C665E] dark:text-[#9AA89E]">
												{m.profile_excluded_empty_desc()}
											</EmptyDescription>
										</EmptyHeader>
									</Empty>
								)}
							</div>
						</section>
					</Card>

					{/* Right Column: Language Preferences, Methodology + Disclaimer, Community Links, Account Actions */}
					<div className="lg:col-span-5 space-y-6">
						<div>
							{/* Language Preference Card (accessible on mobile & desktop) */}
							<Card
								asChild
								className="py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)] overflow-hidden"
							>
								<section aria-labelledby="language-preference-heading">
									<div className="px-4 py-3.5 sm:px-5 border-b border-[#F0EAE0] dark:border-[#22332A] bg-[#FAF8F5]/70 dark:bg-[#121D17]/70">
										<h2
											id="language-preference-heading"
											className="text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
										>
											{m.profile_language_heading()}
										</h2>
									</div>
									<div className="px-4 py-3.5 sm:px-5 flex items-center justify-between gap-3">
										<div className="min-w-0">
											<p className="text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE]">
												{m.profile_language_label()}
											</p>
											<p className="text-xs text-[#5C665E] dark:text-[#9AA89E] mt-0.5">
												{m.profile_language_desc()}
											</p>
										</div>
										<LanguageSwitcher
											surface="light"
											isSignedIn
											showNativeLabel
										/>
									</div>
								</section>
							</Card>

							<div
								className="pwa-install-expand -mx-1"
								data-open={canInstall ? "true" : "false"}
								aria-hidden={!canInstall}
								inert={!canInstall || undefined}
							>
								<div className="pwa-install-expand-inner">
									<div className="pt-6 px-1">
										<Card
											asChild
											className="py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)] overflow-hidden"
										>
											<section aria-labelledby="install-app-heading">
												<div className="px-4 py-3.5 sm:px-5 border-b border-[#F0EAE0] dark:border-[#22332A] bg-[#FAF8F5]/70 dark:bg-[#121D17]/70">
													<h2
														id="install-app-heading"
														className="text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
													>
														{m.profile_install_heading()}
													</h2>
												</div>
												<div className="px-4 py-3.5 sm:px-5 flex items-center justify-between gap-3">
													<div className="flex items-center gap-3 min-w-0">
														<span className="w-9 h-9 rounded-xl bg-[#E3EDE7] dark:bg-[#1E3A2C] border border-[#C8DBD0] dark:border-[#2E5440] text-[#1B4332] dark:text-[#CBE3D4] flex items-center justify-center shrink-0">
															<Smartphone
																className="w-4.5 h-4.5"
																aria-hidden="true"
															/>
														</span>
														<div className="min-w-0">
															<p className="text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE]">
																{m.profile_install_title()}
															</p>
															<p className="text-xs text-[#5C665E] dark:text-[#9AA89E] mt-0.5 text-pretty">
																{m.profile_install_desc()}
															</p>
														</div>
													</div>
													<Button
														type="button"
														tabIndex={canInstall ? undefined : -1}
														aria-disabled={isInstalling || undefined}
														onClick={triggerInstall}
														className="h-auto min-h-10 px-4 py-2 rounded-full bg-[#1B4332] hover:bg-[#245540] dark:bg-[#D8AB54] dark:hover:bg-[#E2BA68] text-[#FCE8C6] dark:text-[#112A1F] text-xs font-bold shrink-0"
													>
														<Download
															className="size-3.5 shrink-0"
															aria-hidden="true"
														/>
														<span>
															{isInstalling
																? m.pwa_install_installing()
																: m.pwa_install_button()}
														</span>
													</Button>
												</div>
											</section>
										</Card>
									</div>
								</div>
							</div>
						</div>

						{/* 3. Methodology & Disclaimer grouped in the same zone */}
						<Card
							asChild
							className="py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)] overflow-hidden"
						>
							<section aria-labelledby="transparency-heading">
								<div className="px-4 py-3.5 sm:px-5 border-b border-[#F0EAE0] dark:border-[#22332A] bg-[#FAF8F5]/70 dark:bg-[#121D17]/70">
									<h2
										id="transparency-heading"
										className="text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
									>
										{m.profile_transparency_heading()}
									</h2>
								</div>

								<div className="divide-y divide-[#F0EAE0] dark:divide-[#22332A]">
									{/* Methodology */}
									<Link
										to="/metodologie"
										search={{ from: "profile" }}
										className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 min-h-14 hover:bg-[#FAF8F5] dark:hover:bg-[#1A2821] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B4332]"
									>
										<div className="flex items-center gap-3 min-w-0">
											<span className="w-9 h-9 rounded-xl bg-[#FEF3C7] dark:bg-amber-950/60 border border-[#F59E0B]/30 text-[#92400E] dark:text-amber-300 flex items-center justify-center shrink-0">
												<Award className="w-4.5 h-4.5" aria-hidden="true" />
											</span>
											<div className="min-w-0">
												<span className="block text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE]">
													{m.profile_methodology_title()}
												</span>
												<span className="block text-xs text-[#5C665E] dark:text-[#9AA89E] truncate">
													{m.profile_methodology_subtitle()}
												</span>
											</div>
										</div>
										<ChevronRight
											className="w-4 h-4 text-[#7D857E] shrink-0"
											aria-hidden="true"
										/>
									</Link>

									{/* Disclaimer */}
									<Link
										to="/disclaimer"
										search={{ from: "profile" }}
										className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 min-h-14 hover:bg-[#FAF8F5] dark:hover:bg-[#1A2821] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B4332]"
									>
										<div className="flex items-center gap-3 min-w-0">
											<span className="w-9 h-9 rounded-xl bg-[#E3EDE7] dark:bg-[#1E3A2C] border border-[#C8DBD0] dark:border-[#2E5440] text-[#1B4332] dark:text-[#CBE3D4] flex items-center justify-center shrink-0">
												<Info className="w-4.5 h-4.5" aria-hidden="true" />
											</span>
											<div className="min-w-0">
												<span className="block text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE]">
													{m.profile_disclaimer_title()}
												</span>
												<span className="block text-xs text-[#5C665E] dark:text-[#9AA89E] truncate">
													{m.profile_disclaimer_subtitle()}
												</span>
											</div>
										</div>
										<ChevronRight
											className="w-4 h-4 text-[#7D857E] shrink-0"
											aria-hidden="true"
										/>
									</Link>
								</div>
							</section>
						</Card>

						{/* 4. Community Links Section */}
						<Card
							asChild
							className="py-0 gap-0 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] shadow-[0_2px_10px_rgba(27,67,50,0.03)] overflow-hidden"
						>
							<section aria-labelledby="community-links-heading">
								<div className="px-4 py-3.5 sm:px-5 border-b border-[#F0EAE0] dark:border-[#22332A] bg-[#FAF8F5]/70 dark:bg-[#121D17]/70 flex items-center justify-between">
									<h2
										id="community-links-heading"
										className="text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
									>
										{m.profile_community_heading()}
									</h2>
								</div>

								<ul className="divide-y divide-[#F0EAE0] dark:divide-[#22332A]">
									{communityLinks.map((item) => {
										const { Icon } = item;
										return (
											<li key={item.id}>
												<a
													href={item.href}
													target="_blank"
													rel="noopener noreferrer"
													className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 min-h-14 hover:bg-[#FAF8F5] dark:hover:bg-[#1A2821] transition-colors group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B4332]"
												>
													<div className="flex items-center gap-3 min-w-0">
														<span
															className={cn(
																"w-9 h-9 rounded-xl border flex items-center justify-center shrink-0",
																item.iconStyle,
															)}
														>
															<Icon
																className="w-4.5 h-4.5"
																aria-hidden="true"
															/>
														</span>
														<div className="min-w-0">
															<span className="block text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE] group-hover:text-[#1B4332] dark:group-hover:text-[#FCE8C6] transition-colors">
																{item.label}
															</span>
															<span className="block text-xs text-[#5C665E] dark:text-[#9AA89E] truncate">
																{item.description}
															</span>
														</div>
													</div>
													<ArrowUpRight
														className="w-4 h-4 text-[#7D857E] group-hover:text-[#1B4332] dark:group-hover:text-[#FCE8C6] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
														aria-hidden="true"
													/>
												</a>
											</li>
										);
									})}

									{/* WhatsApp Group (link placeholder until client provides invite URL) */}
									<li>
										<Button
											type="button"
											variant="ghost"
											onClick={() =>
												toast.info(m.profile_community_whatsapp_toast())
											}
											className="w-full h-auto min-h-14 px-4 py-3.5 sm:px-5 rounded-none justify-between gap-3 text-left font-normal whitespace-normal hover:bg-[#FAF8F5] dark:hover:bg-[#1A2821] group focus-visible:ring-inset focus-visible:ring-[#1B4332]"
										>
											<div className="flex items-center gap-3 min-w-0">
												<span className="w-9 h-9 rounded-xl border bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/50 flex items-center justify-center shrink-0">
													<MessageCircle
														className="w-4.5 h-4.5"
														aria-hidden="true"
													/>
												</span>
												<div className="min-w-0">
													<span className="block text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE]">
														{m.profile_community_whatsapp_title()}
													</span>
													<span className="block text-xs text-[#5C665E] dark:text-[#9AA89E] truncate">
														{m.profile_community_whatsapp_desc()}
													</span>
												</div>
											</div>
											<Badge
												variant="outline"
												className="rounded-full bg-[#F3EFE6] dark:bg-[#1E2E26] border-[#EAE4D7] dark:border-[#2B3D33] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C665E] dark:text-[#9AA89E] shrink-0"
											>
												{m.profile_community_soon()}
											</Badge>
										</Button>
									</li>
								</ul>
							</section>
						</Card>

						{/* 5. Logout & Delete Account (at the bottom) */}
						<section
							aria-labelledby="account-actions-heading"
							className="space-y-3 pt-1"
						>
							<h2 id="account-actions-heading" className="sr-only">
								{m.profile_actions_aria()}
							</h2>

							<Button
								type="button"
								variant="outline"
								disabled={isLoggingOut}
								onClick={handleLogout}
								className="w-full h-auto min-h-12 px-4 py-3 rounded-2xl bg-white dark:bg-[#16221C] border-[#EAE4D7] dark:border-[#24362D] hover:border-[#C9B382] dark:hover:border-[#365043] hover:bg-[#FAF8F5] dark:hover:bg-[#1A2821] hover:text-[#1B3328] dark:hover:text-[#EDF2EE] shadow-[0_2px_10px_rgba(27,67,50,0.03)] gap-2.5 text-sm font-bold text-[#1B3328] dark:text-[#EDF2EE] focus-visible:ring-[#1B4332]"
							>
								<LogOut className="size-4 shrink-0" aria-hidden="true" />
								<span>{m.profile_logout()}</span>
							</Button>

							{!isAdmin && (
								<Card className="flex-row items-center justify-between gap-3 rounded-2xl border-rose-200/70 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/15 px-4 py-3.5 shadow-none">
									<div className="min-w-0">
										<p className="text-xs font-bold text-rose-800 dark:text-rose-300">
											{m.profile_delete_account_title()}
										</p>
										<p className="text-[11px] text-rose-700/80 dark:text-rose-300/75 mt-0.5">
											{m.profile_delete_account_desc()}
										</p>
									</div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => handleDeleteDialogOpenChange(true)}
										className="h-auto min-h-9 px-3 py-1.5 rounded-xl bg-white dark:bg-[#16221C] border-rose-200 dark:border-rose-800/60 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white hover:border-rose-600 dark:hover:bg-rose-700 shadow-none shrink-0 focus-visible:ring-rose-600"
									>
										<Trash2 className="size-3.5" aria-hidden="true" />
										<span>{m.profile_delete_btn()}</span>
									</Button>
								</Card>
							)}
						</section>
					</div>
				</div>
			</main>

			{/* Edit Name Dialog */}
			<Dialog open={isEditNameOpen} onOpenChange={setIsEditNameOpen}>
				<DialogContent className="sm:max-w-md rounded-2xl border-[#EAE4D7] dark:border-[#24362D] bg-white dark:bg-[#16221C] p-5 sm:p-6 text-[#1B3328] dark:text-[#EDF2EE] gap-0">
					<DialogHeader className="text-left">
						<DialogTitle className="text-lg font-bold tracking-tight text-[#1B3328] dark:text-[#FBF4E6]">
							{m.profile_edit_dialog_title()}
						</DialogTitle>
						<DialogDescription className="text-xs sm:text-sm text-[#5C665E] dark:text-[#9AA89E]">
							{m.profile_edit_dialog_desc()}
						</DialogDescription>
					</DialogHeader>

					<form onSubmit={handleSaveName} className="mt-5 space-y-4">
						<div className="space-y-1.5">
							<Label
								htmlFor={firstNameInputId}
								className="block text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
							>
								{m.profile_edit_first_name()}
							</Label>
							<Input
								id={firstNameInputId}
								type="text"
								required
								autoComplete="given-name"
								value={draftFirstName}
								onChange={(e) => setDraftFirstName(e.target.value)}
								placeholder={m.onboarding_first_name_placeholder()}
								className="h-auto min-h-11 px-3.5 py-2 rounded-xl bg-[#FAF8F5] dark:bg-[#121D17] border-[#EAE4D7] dark:border-[#2B3D33] text-base pointer-fine:md:text-sm text-[#1B3328] dark:text-[#EDF2EE] shadow-none focus-visible:border-[#2D5A44] focus-visible:ring-2 focus-visible:ring-[#2D5A44]/25"
							/>
						</div>

						<div className="space-y-1.5">
							<Label
								htmlFor={lastNameInputId}
								className="block text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
							>
								{m.profile_edit_last_name()}
							</Label>
							<Input
								id={lastNameInputId}
								type="text"
								autoComplete="family-name"
								value={draftLastName}
								onChange={(e) => setDraftLastName(e.target.value)}
								placeholder={m.onboarding_last_name_placeholder()}
								className="h-auto min-h-11 px-3.5 py-2 rounded-xl bg-[#FAF8F5] dark:bg-[#121D17] border-[#EAE4D7] dark:border-[#2B3D33] text-base pointer-fine:md:text-sm text-[#1B3328] dark:text-[#EDF2EE] shadow-none focus-visible:border-[#2D5A44] focus-visible:ring-2 focus-visible:ring-[#2D5A44]/25"
							/>
						</div>

						<DialogFooter className="pt-2">
							<Button
								type="button"
								variant="outline"
								disabled={isSavingName}
								onClick={() => setIsEditNameOpen(false)}
								className="h-auto min-h-10 px-4 py-2 rounded-xl border-[#EAE4D7] dark:border-[#2B3D33] text-xs font-bold text-[#5C665E] dark:text-[#9AA89E] hover:bg-[#FAF8F5] dark:hover:bg-[#1E2E26] shadow-none"
							>
								{m.common_cancel()}
							</Button>
							<Button
								type="submit"
								disabled={isSavingName}
								className="h-auto min-h-10 px-5 py-2 rounded-xl bg-[#1B4332] text-[#FCE8C6] text-xs font-bold hover:bg-[#245540] shadow-none"
							>
								{isSavingName ? m.profile_edit_saving() : m.profile_edit_save()}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Delete Account Confirmation AlertDialog */}
			<AlertDialog
				open={isDeleteDialogOpen}
				onOpenChange={handleDeleteDialogOpenChange}
			>
				<AlertDialogContent className="sm:max-w-md rounded-2xl border-[#EAE4D7] dark:border-[#24362D] bg-white dark:bg-[#16221C] p-5 sm:p-6 text-[#1B3328] dark:text-[#EDF2EE]">
					<AlertDialogHeader className="text-left sm:place-items-start">
						<div className="flex items-start gap-3">
							<span className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
								<AlertTriangle className="w-5 h-5" aria-hidden="true" />
							</span>
							<div>
								<AlertDialogTitle className="text-lg font-bold tracking-tight text-[#1B3328] dark:text-[#FBF4E6]">
									{m.profile_delete_dialog_title()}
								</AlertDialogTitle>
								<AlertDialogDescription className="text-xs sm:text-sm text-[#5C665E] dark:text-[#9AA89E] mt-1 leading-relaxed">
									{m.profile_delete_dialog_desc()}
								</AlertDialogDescription>
							</div>
						</div>
					</AlertDialogHeader>

					{requiresFreshSession ? (
						<div className="mt-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2">
							<p className="text-xs font-bold text-amber-900 dark:text-amber-200">
								{m.profile_delete_fresh_session_title()}
							</p>
							<p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
								{m.profile_delete_fresh_session_desc()}
							</p>
						</div>
					) : accountInfo?.hasPassword ? (
						<div className="mt-2 space-y-1.5">
							<Label
								htmlFor={deletePasswordInputId}
								className="block text-xs font-bold uppercase tracking-wider text-[#5C665E] dark:text-[#9AA89E]"
							>
								{m.profile_delete_password_label()}
							</Label>
							<Input
								id={deletePasswordInputId}
								type="password"
								autoComplete="current-password"
								disabled={isDeletingAccount}
								value={deletePassword}
								onChange={(e) => {
									setDeletePassword(e.target.value);
									if (deleteError) setDeleteError(null);
								}}
								placeholder={m.profile_delete_password_placeholder()}
								className="h-auto min-h-11 px-3.5 py-2 rounded-xl bg-[#FAF8F5] dark:bg-[#121D17] border-[#EAE4D7] dark:border-[#2B3D33] text-base pointer-fine:md:text-sm text-[#1B3328] dark:text-[#EDF2EE] shadow-none focus-visible:border-rose-600 focus-visible:ring-2 focus-visible:ring-rose-500/25"
							/>
							{deleteError && (
								<p className="text-xs font-medium text-rose-700 dark:text-rose-300">
									{deleteError}
								</p>
							)}
						</div>
					) : (
						<div className="mt-2 space-y-1.5">
							<p className="text-xs text-[#5C665E] dark:text-[#9AA89E]">
								{m.profile_delete_google_note()}
							</p>
							{deleteError && (
								<p className="text-xs font-medium text-rose-700 dark:text-rose-300">
									{deleteError}
								</p>
							)}
						</div>
					)}

					<AlertDialogFooter className="mt-2">
						<AlertDialogCancel
							disabled={isDeletingAccount}
							className="h-auto min-h-10 px-4 py-2 rounded-xl border-[#EAE4D7] dark:border-[#2B3D33] bg-[#FAF8F5] dark:bg-[#1E2C25] text-xs font-bold text-[#1B3328] dark:text-[#EDF2EE] hover:bg-[#F3EFE6] dark:hover:bg-[#25362D] shadow-none"
						>
							{m.profile_delete_keep()}
						</AlertDialogCancel>
						{requiresFreshSession ? (
							<Button
								type="button"
								variant="destructive"
								disabled={isDeletingAccount}
								onClick={handleReauthenticateForDelete}
								className="h-auto min-h-10 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-none"
							>
								{m.profile_delete_reauth_btn()}
							</Button>
						) : (
							<Button
								type="button"
								variant="destructive"
								disabled={isDeletingAccount}
								onClick={handleConfirmDeleteAccount}
								className="h-auto min-h-10 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 shadow-none"
							>
								{isDeletingAccount
									? m.profile_delete_deleting()
									: m.profile_delete_confirm()}
							</Button>
						)}
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
