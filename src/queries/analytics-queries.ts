import { queryOptions } from "@tanstack/react-query";
import {
	getAdminDashboardStats,
	getAdminUsers,
} from "#/server/analytics-functions";

export function adminUsersQueryOptions(pageIndex = 0, search = "") {
	return queryOptions({
		queryKey: ["adminUsers", pageIndex, search],
		queryFn: () => getAdminUsers({ data: { pageIndex, search } }),
		staleTime: 30_000,
	});
}

export function adminDashboardStatsQueryOptions() {
	return queryOptions({
		queryKey: ["adminDashboardStats"],
		queryFn: () => getAdminDashboardStats(),
		staleTime: 1000 * 60,
	});
}
