import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import {
	getPaginatedSearchResults,
	getSearchCategorySections,
	getSearchResults,
} from "#/server/search-functions";

export type SearchOptionsArgs = {
	q?: string;
	storeId?: string;
	categoryId?: string;
	subCategoryIds?: string[];
	score?: "gold" | "silver" | "bronze" | "none";
	browseUserId?: string;
};

export function matchesBrowseUser(
	[, filters]: readonly unknown[],
	userId: string,
): boolean {
	return (
		typeof filters === "object" &&
		filters !== null &&
		"browseUserId" in filters &&
		filters.browseUserId === userId
	);
}

export const searchQueryOptions = (args: SearchOptionsArgs) => {
	const { browseUserId, ...filters } = args;
	return queryOptions({
		queryKey: ["searchResults", args],
		queryFn: () =>
			getSearchResults({
				data: { ...filters, hideFlagged: browseUserId ? true : undefined },
			}),
	});
};

export type SearchCategorySectionsArgs = {
	q?: string;
	storeId?: string;
	score?: "gold" | "silver" | "bronze" | "none";
	limitPerCategory?: number;
	browseUserId?: string;
};

export const searchCategorySectionsQueryOptions = (
	args: SearchCategorySectionsArgs,
) => {
	const { browseUserId, ...filters } = args;
	return queryOptions({
		queryKey: ["searchCategorySections", args],
		queryFn: () =>
			getSearchCategorySections({
				data: { ...filters, hideFlagged: browseUserId ? true : undefined },
			}),
	});
};

export const infiniteSearchQueryOptions = (
	args: SearchOptionsArgs & { pageSize?: number },
) => {
	const { q, storeId, categoryId, subCategoryIds, score, browseUserId } = args;
	const pageSize = args.pageSize ?? 24;
	const filters = { q, storeId, categoryId, subCategoryIds, score };
	return infiniteQueryOptions({
		queryKey: [
			"searchResultsInfinite",
			{
				...filters,
				pageSize,
				...(browseUserId ? { browseUserId } : {}),
			},
		],
		initialPageParam: 0,
		queryFn: ({ pageParam }) =>
			getPaginatedSearchResults({
				data: {
					...filters,
					hideFlagged: browseUserId ? true : undefined,
					limit: pageSize,
					offset: pageParam,
				},
			}),
		getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
	});
};
