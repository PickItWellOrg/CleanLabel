import { queryOptions } from "@tanstack/react-query";
import {
	getUserAccountInfo,
	getUserExcludedIngredients,
	getUserFavoriteProducts,
} from "#/server/profile-functions";

export const userAccountInfoQueryOptions = () =>
	queryOptions({
		queryKey: ["userAccountInfo"],
		queryFn: () => getUserAccountInfo(),
	});

export const userExcludedIngredientsQueryOptions = () =>
	queryOptions({
		queryKey: ["userExcludedIngredients"],
		queryFn: () => getUserExcludedIngredients(),
	});

export const userFavoriteProductsQueryOptions = () =>
	queryOptions({
		queryKey: ["userFavoriteProducts"],
		queryFn: () => getUserFavoriteProducts(),
	});
