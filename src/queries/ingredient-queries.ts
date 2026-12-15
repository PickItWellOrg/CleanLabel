import { queryOptions } from "@tanstack/react-query";
import {
	getIngredientChoices,
	getIngredients,
} from "#/server/ingredient-functions";

type IngredientPage = Parameters<typeof getIngredients>[0]["data"];

export const ingredientsQueryOptions = (args?: IngredientPage) =>
	queryOptions({
		queryKey: ["ingredients", args],
		queryFn: () =>
			getIngredients({ data: args || { pageIndex: 0, pageSize: 1000 } }),
	});

export const ingredientChoicesQueryOptions = () =>
	queryOptions({
		queryKey: ["ingredients", "choices"],
		queryFn: () => getIngredientChoices(),
	});
