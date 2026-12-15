import { type ReactNode, Suspense, useId } from "react";
import {
	useBrowseFilter,
	useExcludedIngredientIds,
} from "#/components/app/user-product-preferences";
import { Spinner } from "#/components/ui/spinner";
import { Switch } from "#/components/ui/switch";
import { m } from "#/paraglide/messages.js";

export function BrowseResults({ children }: { children: ReactNode }) {
	const { ready } = useBrowseFilter();
	const loading = (
		<div className="flex justify-center py-16">
			<Spinner
				className="size-6 text-brand-link"
				aria-label={m.common_loading_products()}
			/>
		</div>
	);
	if (!ready) return loading;
	return <Suspense fallback={loading}>{children}</Suspense>;
}

export function FlaggedFilter() {
	const { browseUserId, setHideFlagged } = useBrowseFilter();
	const exclusions = useExcludedIngredientIds();
	const id = useId();
	if (!exclusions.size) return null;
	return (
		<div className="col-span-2 flex items-center gap-3">
			<Switch
				id={id}
				checked={Boolean(browseUserId)}
				onCheckedChange={setHideFlagged}
				aria-describedby={`${id}-hint`}
			/>
			<div>
				<label
					htmlFor={id}
					className="block cursor-pointer text-[13px] font-semibold"
				>
					{m.search_hide_flagged()}
				</label>
				<p id={`${id}-hint`} className="text-xs text-muted-foreground">
					{m.search_hide_flagged_desc()}
				</p>
			</div>
		</div>
	);
}
