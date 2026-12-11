import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { cn } from "#/lib/utils";

const STORE_AVATAR_PALETTES = [
	"bg-accent text-accent-foreground border-primary/20",
	"bg-warning text-warning-foreground border-warning-border/50",
	"bg-sky-50 text-sky-900 border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800/50",
	"bg-rose-50 text-rose-900 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800/50",
	"bg-amber-50 text-amber-900 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/50",
	"bg-purple-50 text-purple-900 border-purple-200/80 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800/50",
] as const;

function getStoreInitials(name: string): string {
	const words = name
		.trim()
		.split(/\s+/)
		.filter((w) => w.length > 0);
	if (words.length === 0) return "S";
	if (words.length === 1) {
		return words[0].slice(0, 2).toUpperCase();
	}
	return (words[0][0] + words[1][0]).toUpperCase();
}

function getPaletteForStore(name: string) {
	let hash = 0;
	for (let i = 0; i < name.length; i++) {
		hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
	}
	return STORE_AVATAR_PALETTES[hash % STORE_AVATAR_PALETTES.length];
}

type StoreAvatarProps = {
	name: string;
	logoUrl?: string | null;
	size?: "xs" | "sm" | "md" | "lg";
	className?: string;
};

const SIZE_CLASSES = {
	xs: "size-5 text-[9px] rounded-full",
	sm: "size-6 text-[10px] rounded-full",
	md: "size-10 text-xs rounded-xl",
	lg: "size-12 text-sm rounded-2xl",
} as const;

const RADIUS_CLASSES = {
	xs: "rounded-full",
	sm: "rounded-full",
	md: "rounded-xl",
	lg: "rounded-2xl",
} as const;

/**
 * Displays a store's custom icon if configured, or a crisp copyright-safe
 * monogram badge harmonized with the Botanical Grocery palette.
 */
export function StoreAvatar({
	name,
	logoUrl,
	size = "md",
	className,
}: StoreAvatarProps) {
	const initials = getStoreInitials(name);
	const palette = getPaletteForStore(name);
	const radiusClass = RADIUS_CLASSES[size];

	return (
		<Avatar className={cn(SIZE_CLASSES[size], className)}>
			{logoUrl ? (
				<AvatarImage
					src={logoUrl}
					alt=""
					loading="lazy"
					className={cn(
						"object-cover border border-border bg-white",
						radiusClass,
					)}
				/>
			) : null}
			<AvatarFallback
				aria-hidden="true"
				className={cn(
					"border font-extrabold tracking-tight text-[length:inherit]",
					radiusClass,
					palette,
				)}
			>
				{initials}
			</AvatarFallback>
		</Avatar>
	);
}
