import { queryOptions } from "@tanstack/react-query";
import {
	getPendingStoreSubmissionsCount,
	getStoreSubmissions,
} from "#/server/store-submission-functions";

export const STORE_SUBMISSIONS_PAGE_SIZE = 20;

export type StoreSubmissionsQueryArgs = {
	status: "pending_review" | "approved" | "rejected" | "all";
	pageIndex: number;
	pageSize: number;
};

export function storeSubmissionsQueryOptions(args: StoreSubmissionsQueryArgs) {
	return queryOptions({
		queryKey: ["storeSubmissions", args],
		queryFn: () => getStoreSubmissions({ data: args }),
	});
}

export function pendingStoreSubmissionsCountQueryOptions() {
	return queryOptions({
		queryKey: ["pendingStoreSubmissionsCount"],
		queryFn: () => getPendingStoreSubmissionsCount(),
	});
}
