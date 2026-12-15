import { setResponseHeader } from "@tanstack/react-start/server";
import { withoutExcludedIngredients } from "#/db/search-helpers";
import { ensureSession } from "./auth-functions";

export async function getBrowseExclusionCondition(hideFlagged?: boolean) {
	if (!hideFlagged) return undefined;

	setResponseHeader("Cache-Control", "private, no-store");
	const session = await ensureSession();
	return withoutExcludedIngredients(session.user.id);
}
