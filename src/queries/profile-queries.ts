import { type QueryClient, queryOptions } from "@tanstack/react-query";
import {
	readBrowsePreference,
	reconcileBrowsePreference,
} from "#/lib/browse-preference";
import {
	getUserAccountInfo,
	getUserExcludedIngredients,
	getUserFavoriteProducts,
	type setExcludedIngredient,
} from "#/server/profile-functions";
import { matchesBrowseUser } from "./search-queries";

export const userAccountInfoQueryOptions = () =>
	queryOptions({
		queryKey: ["userAccountInfo"],
		queryFn: () => getUserAccountInfo(),
	});

export const userExcludedIngredientsQueryOptions = (userId: string) =>
	queryOptions({
		queryKey: ["userExcludedIngredients", userId],
		queryFn: () => getUserExcludedIngredients(),
	});

export const userFavoriteProductsQueryOptions = () =>
	queryOptions({
		queryKey: ["userFavoriteProducts"],
		queryFn: () => getUserFavoriteProducts(),
	});

export function getBrowseUserId(client: QueryClient, userId: string) {
	if (!readBrowsePreference(userId)) return undefined;
	const { queryKey } = userExcludedIngredientsQueryOptions(userId);
	return client.getQueryData(queryKey)?.length === 0 ? undefined : userId;
}

export async function refreshExcludedIngredients(
	client: QueryClient,
	userId: string,
	result: Awaited<ReturnType<typeof setExcludedIngredient>>,
) {
	const { queryKey } = userExcludedIngredientsQueryOptions(userId);
	await client.cancelQueries({ queryKey });
	client.setQueryData(queryKey, result.exclusions);
	reconcileBrowsePreference(userId, result.exclusions.length);

	// Keep confirmed rows if revalidation fails. Personal previews and totals
	// must be discarded even if they have no active observers.
	return Promise.all([
		client.invalidateQueries({ queryKey }),
		client.resetQueries({
			predicate: ({ queryKey }) => matchesBrowseUser(queryKey, userId),
		}),
	]);
}
