import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
	createColumnHelper,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import {
	AdminDataTable,
	AdminTablePagination,
} from "#/components/admin/AdminDataTable";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
} from "#/components/ui/input-group";
import { useDebounce } from "#/hooks/use-debounce";
import { ANALYTICS_TIMEZONE } from "#/lib/analytics-client";
import { cn } from "#/lib/utils";
import { adminUsersQueryOptions } from "#/queries/analytics-queries";
import type { getAdminUsers } from "#/server/analytics-functions";

export const Route = createFileRoute("/_protected/admin/users")({
	head: () => ({
		meta: [{ title: "Users | PickItWell Admin" }],
	}),
	loader: async ({ context: { queryClient } }) => {
		await queryClient.query({
			...adminUsersQueryOptions(),
			staleTime: "static",
		});
	},
	component: AdminUsersPage,
});

type UserRow = Awaited<ReturnType<typeof getAdminUsers>>["rows"][number];
const EMPTY_USERS: UserRow[] = [];
const features = tableFeatures({});
const column = createColumnHelper<typeof features, UserRow>();
const dateFormat = new Intl.DateTimeFormat("en-GB", {
	dateStyle: "medium",
	timeStyle: "short",
	timeZone: ANALYTICS_TIMEZONE,
});

function renderDate(value: Date | null) {
	return value ? (
		<time
			className="whitespace-nowrap tabular-nums"
			dateTime={value.toISOString()}
		>
			{dateFormat.format(value)}
		</time>
	) : (
		<span className="text-muted-foreground">Not recorded</span>
	);
}

function activityColumn(days: number, header: string) {
	return column.display({
		id: `active${days}d`,
		header,
		cell: ({ row }) => {
			const { role, daysSinceActivity } = row.original;
			if (role === "admin") {
				return <span className="text-muted-foreground">N/A</span>;
			}
			return daysSinceActivity !== null && daysSinceActivity < days ? (
				<Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
					Yes
				</Badge>
			) : (
				<span className="text-muted-foreground">No</span>
			);
		},
	});
}

const columns = column.columns([
	column.accessor("name", {
		header: "Name",
		cell: ({ getValue, row }) => (
			<div className="flex items-center gap-2 font-medium">
				<span className="min-w-28 wrap-anywhere">{getValue() || "—"}</span>
				{row.original.role === "admin" && (
					<Badge variant="secondary">Admin</Badge>
				)}
			</div>
		),
	}),
	column.accessor("email", {
		header: "Email",
		cell: ({ getValue }) => (
			<span className="block min-w-44 wrap-anywhere">{getValue()}</span>
		),
	}),
	column.accessor("createdAt", {
		header: "Signed up",
		cell: ({ getValue }) => renderDate(getValue()),
	}),
	column.accessor("lastLoginAt", {
		header: "Last login",
		cell: ({ getValue }) => renderDate(getValue()),
	}),
	activityColumn(1, "Active today"),
	activityColumn(7, "Last 7 days"),
	activityColumn(30, "Last 30 days"),
]);

function AdminUsersPage() {
	const [input, setInput] = useState("");
	const [pageIndex, setPageIndex] = useState(0);
	const search = useDebounce(input.trim(), 300);
	const { data, isFetching, isError, refetch } = useQuery({
		...adminUsersQueryOptions(pageIndex, search),
		placeholderData: keepPreviousData,
	});
	const busy = isFetching || input.trim() !== search;
	const table = useTable({
		features,
		columns,
		data: data?.rows ?? EMPTY_USERS,
		getRowId: (row) => row.id,
	});

	return (
		<div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-5 p-4 md:p-6">
			<header className="flex items-start justify-between gap-4">
				<div className="space-y-1">
					<h1 className="text-2xl font-bold tracking-tight">Users</h1>
					<p className="text-sm text-muted-foreground">
						Activity shows whether a client opened the app during each period.
						All periods include today and use Bucharest time.
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => refetch()}
					disabled={busy}
				>
					<RefreshCw
						aria-hidden="true"
						className={cn("size-4", isFetching && "animate-spin")}
					/>
					Refresh
				</Button>
			</header>

			<div className="flex flex-wrap items-center justify-between gap-3">
				<InputGroup className="sm:w-80 bg-white dark:bg-slate-900">
					<InputGroupAddon>
						<Search aria-hidden="true" />
					</InputGroupAddon>
					<InputGroupInput
						type="search"
						aria-label="Search users by name or email"
						placeholder="Search by name or email"
						maxLength={320}
						value={input}
						onChange={(event) => {
							setInput(event.target.value);
							setPageIndex(0);
						}}
					/>
				</InputGroup>
				<output className="text-sm text-muted-foreground tabular-nums">
					{busy
						? "Loading users…"
						: data &&
							`${data.rowCount.toLocaleString()} ${data.rowCount === 1 ? "account" : "accounts"}`}
				</output>
			</div>
			{isError && (
				<p role="alert" className="text-sm text-destructive">
					Couldn’t load users. Select Refresh to try again.
				</p>
			)}
			{data && (
				<AdminDataTable
					table={table}
					minTableWidthClass="min-w-[960px]"
					emptyMessage={
						search ? "No users match your search." : "No users yet."
					}
					footer={
						(data.pageCount > 1 || pageIndex > 0) && (
							<AdminTablePagination
								pageIndex={pageIndex}
								pageCount={data.pageCount}
								canPreviousPage={!busy && pageIndex > 0}
								canNextPage={!busy && pageIndex + 1 < data.pageCount}
								onPreviousPage={() => setPageIndex(pageIndex - 1)}
								onNextPage={() => setPageIndex(pageIndex + 1)}
							/>
						)
					}
				/>
			)}
		</div>
	);
}
