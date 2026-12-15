import { type QueryClient, queryOptions } from "@tanstack/react-query";
import {
	getUserAccountInfo,
	getUserExcludedIngredients,
	getUserFavoriteProducts,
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

export function refreshExcludedIngredients(
	client: QueryClient,
	userId: string,
) {
	// Reset cancels in-flight requests, drops inactive results and refetches
	// active observers. Invalidation alone can leave stale previews on return.
	return Promise.all([
		client.resetQueries({
			queryKey: userExcludedIngredientsQueryOptions(userId).queryKey,
		}),
		client.resetQueries({
			predicate: ({ queryKey }) => matchesBrowseUser(queryKey, userId),
		}),
	]);
}
