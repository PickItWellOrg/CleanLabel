import { queryOptions } from "@tanstack/react-query";
import { getStoreExclusiveProducts, getStores } from "#/server/store-functions";

export type StoresQueryFilters = {
	score?: "gold" | "silver" | "bronze" | "none";
	browseUserId?: string;
};

export function storesQueryOptions(filters?: StoresQueryFilters) {
	const { score, browseUserId } = filters ?? {};
	const publicKey = score ? ["stores", { score }] : ["stores"];
	return queryOptions({
		queryKey: browseUserId ? ["stores", { score, browseUserId }] : publicKey,
		queryFn: () =>
			getStores({
				data: { score, hideFlagged: browseUserId ? true : undefined },
			}),
	});
}

export function storeExclusiveProductsQueryOptions(storeId?: string | null) {
	return queryOptions({
		queryKey: ["storeExclusiveProducts", storeId],
		queryFn: () =>
			storeId
				? getStoreExclusiveProducts({ data: { id: storeId } })
				: Promise.resolve([]),
		enabled: !!storeId,
	});
}
