import { useQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	Outlet,
	redirect,
	useLocation,
} from "@tanstack/react-router";
import { useMemo } from "react";
import { buildSeoHead } from "#/lib/seo";
import { m } from "#/paraglide/messages.js";
import { openErrorReportsCountQueryOptions } from "#/queries/error-report-queries";
import { pendingStoreSubmissionsCountQueryOptions } from "#/queries/store-submission-queries";
import { AppSidebar } from "@/components/app-sidebar";
import { Badge } from "@/components/ui/badge";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
	SidebarInset,
	SidebarProvider,
	SidebarTrigger,
} from "@/components/ui/sidebar";

export const Route = createFileRoute("/_protected/admin")({
	beforeLoad: ({ context }) => {
		if (context.session.user.role !== "admin") {
			throw redirect({
				to: "/app",
			});
		}
	},
	loader: async ({ context: { queryClient } }) => {
		await Promise.all([
			queryClient.query({
				...pendingStoreSubmissionsCountQueryOptions(),
				staleTime: "static",
			}),
			queryClient.query({
				...openErrorReportsCountQueryOptions(),
				staleTime: "static",
			}),
		]);
	},
	head: () =>
		buildSeoHead({
			title: m.admin_meta_title(),
			noindex: true,
		}),
	component: RouteComponent,
});

function RouteComponent() {
	const location = useLocation();
	const { data: pendingStoreSubmissions } = useQuery(
		pendingStoreSubmissionsCountQueryOptions(),
	);
	const pendingCount = pendingStoreSubmissions?.count ?? 0;

	const { data: openErrorReports } = useQuery(
		openErrorReportsCountQueryOptions(),
	);
	const openReportsCount = openErrorReports?.count ?? 0;

	const sidebarData = useMemo(
		() => [
			{
				title: "Overview",
				items: [
					{
						title: "Dashboard",
						url: "/admin",
						isActive:
							location.pathname === "/admin" || location.pathname === "/admin/",
					},
				],
			},
			{
				title: "Products",
				items: [
					{
						title: "All Products",
						url: "/admin/all-products",
						isActive: location.pathname === "/admin/all-products",
					},
					{
						title: "Add Product",
						url: "/admin/add-product",
						isActive: location.pathname === "/admin/add-product",
					},
					{
						title: "Error Reports",
						url: "/admin/error-reports",
						isActive: location.pathname === "/admin/error-reports",
						badge:
							openReportsCount > 0 ? (
								<Badge className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-500 text-white tabular-nums">
									{openReportsCount}
								</Badge>
							) : undefined,
					},
				],
			},
			{
				title: "Stores",
				items: [
					{
						title: "All Stores",
						url: "/admin/all-stores",
						isActive: location.pathname === "/admin/all-stores",
					},
					{
						title: "Store Submissions",
						url: "/admin/store-submissions",
						isActive: location.pathname === "/admin/store-submissions",
						badge:
							pendingCount > 0 ? (
								<Badge className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-500 text-white tabular-nums">
									{pendingCount}
								</Badge>
							) : undefined,
					},
				],
			},
			{
				title: "Categories",
				items: [
					{
						title: "All Categories",
						url: "/admin/all-categories",
						isActive: location.pathname === "/admin/all-categories",
					},
					{
						title: "Category Mappings",
						url: "/admin/category-mappings",
						isActive: location.pathname === "/admin/category-mappings",
					},
				],
			},
			{
				title: "Ingredients",
				items: [
					{
						title: "All Ingredients",
						url: "/admin/all-ingredients",
						isActive: location.pathname === "/admin/all-ingredients",
					},
					{
						title: "Ingredient Mappings",
						url: "/admin/ingredient-mappings",
						isActive: location.pathname === "/admin/ingredient-mappings",
					},
				],
			},
		],
		[location.pathname, pendingCount, openReportsCount],
	);

	const { breadcrumbGroup, breadcrumbPage } = useMemo(() => {
		const activeGroup = sidebarData.find((group) =>
			group.items.some((item) => item.isActive),
		);
		const activeItem = activeGroup?.items.find((item) => item.isActive);

		return {
			breadcrumbGroup: activeGroup?.title || "Logistics",
			breadcrumbPage: activeItem?.title || "",
		};
	}, [sidebarData]);

	return (
		<SidebarProvider>
			<AppSidebar sidebarData={sidebarData} />
			<SidebarInset lang="en">
				<header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
					<SidebarTrigger className="-ml-1" />
					<Separator
						orientation="vertical"
						className="mr-2 data-[orientation=vertical]:h-4"
					/>
					<Breadcrumb>
						<BreadcrumbList>
							<BreadcrumbItem className="hidden md:block">
								{breadcrumbGroup}
							</BreadcrumbItem>
							<BreadcrumbSeparator className="hidden md:block" />
							<BreadcrumbItem>
								<BreadcrumbPage>{breadcrumbPage || "Overview"}</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
				</header>

				<Outlet />
			</SidebarInset>
		</SidebarProvider>
	);
}
