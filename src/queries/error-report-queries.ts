import { queryOptions } from "@tanstack/react-query";
import {
	getMyOpenProductErrorReport,
	getOpenErrorReportsCount,
	getOpenErrorReportsForProduct,
	getProductErrorReports,
} from "#/server/error-report-functions";

export type ProductErrorReportsQueryArgs = {
	pageIndex: number;
	pageSize: number;
	status: "open" | "resolved" | "dismissed" | "all";
	globalFilter?: string;
};

export function myOpenProductErrorReportQueryOptions(productId: string) {
	return queryOptions({
		queryKey: ["myOpenProductErrorReport", productId],
		queryFn: () => getMyOpenProductErrorReport({ data: productId }),
	});
}

export function productErrorReportsQueryOptions(
	args: ProductErrorReportsQueryArgs,
) {
	return queryOptions({
		queryKey: ["productErrorReports", args],
		queryFn: () => getProductErrorReports({ data: args }),
	});
}

export function openErrorReportsCountQueryOptions() {
	return queryOptions({
		queryKey: ["openErrorReportsCount"],
		queryFn: () => getOpenErrorReportsCount(),
	});
}

export function productOpenErrorReportsQueryOptions(productId: string) {
	return queryOptions({
		queryKey: ["productOpenErrorReports", productId],
		queryFn: () => getOpenErrorReportsForProduct({ data: productId }),
	});
}
