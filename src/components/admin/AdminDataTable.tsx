import { flexRender } from "@tanstack/react-table";
import { ArrowLeftRight, Trash2 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { cn } from "#/lib/utils";

type PinnableColumn = {
	id: string;
	getIsPinned?: () => false | "start" | "end";
	getStart?: (position?: false | "start" | "end" | "center") => number;
	getAfter?: (position?: false | "start" | "end" | "center") => number;
	getSize?: () => number;
	columnDef: {
		header?: unknown;
		cell?: unknown;
	};
};

type AdminTableHeader = {
	id: string;
	isPlaceholder: boolean;
	column: PinnableColumn;
	getContext: () => unknown;
};

type AdminTableCell = {
	id: string;
	column: PinnableColumn;
	getContext: () => unknown;
};

type AdminTableRow = {
	id: string;
	getAllCells: () => AdminTableCell[];
	getVisibleCells?: () => AdminTableCell[];
};

export type AdminTableLike = {
	getHeaderGroups: () => Array<{
		id: string;
		headers: AdminTableHeader[];
	}>;
	getRowModel: () => {
		rows: AdminTableRow[];
	};
	getAllLeafColumns: () => Array<{ id: string }>;
	getVisibleLeafColumns?: () => Array<{ id: string }>;
};

function getPinnedCellStyle(
	column: PinnableColumn,
	isHeader: boolean,
): CSSProperties | undefined {
	const pinned = column.getIsPinned?.() ?? false;
	if (!pinned) return undefined;

	const size = column.getSize?.();
	return {
		position: "sticky",
		insetInlineStart:
			pinned === "start" ? `${column.getStart?.("start") ?? 0}px` : undefined,
		insetInlineEnd:
			pinned === "end" ? `${column.getAfter?.("end") ?? 0}px` : undefined,
		width: size ? `${size}px` : undefined,
		minWidth: size ? `${size}px` : undefined,
		zIndex: isHeader ? 20 : 10,
	};
}

export function DeleteIconButton({
	label = "Delete",
	onClick,
	disabled,
	className,
}: {
	label?: string;
	onClick: () => void;
	disabled?: boolean;
	className?: string;
}) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					disabled={disabled}
					onClick={onClick}
					aria-label={label}
					className={cn(
						"text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50",
						className,
					)}
				>
					<Trash2 className="h-4 w-4" aria-hidden="true" />
				</Button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}

/**
 * Shared admin data-table card with TanStack column pinning sticky offsets,
 * visible horizontal overflow cues, and compact cell spacing.
 */
export function AdminDataTable({
	table,
	emptyMessage,
	minTableWidthClass,
	footer,
}: {
	table: AdminTableLike;
	emptyMessage: string;
	minTableWidthClass?: string;
	footer?: ReactNode;
}) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const tableRef = useRef<HTMLTableElement>(null);
	const [scrollState, setScrollState] = useState({
		canScrollLeft: false,
		canScrollRight: false,
	});

	const updateScrollState = useCallback(() => {
		const el = scrollRef.current;
		if (!el) return;
		const canScrollLeft = el.scrollLeft > 2;
		const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
		setScrollState((prev) =>
			prev.canScrollLeft === canScrollLeft &&
			prev.canScrollRight === canScrollRight
				? prev
				: { canScrollLeft, canScrollRight },
		);
	}, []);

	const visibleColumnCount =
		table.getVisibleLeafColumns?.().length ?? table.getAllLeafColumns().length;

	useEffect(() => {
		const el = scrollRef.current;
		const tbl = tableRef.current;
		if (!el) return;

		updateScrollState();

		const onScroll = () => updateScrollState();
		el.addEventListener("scroll", onScroll, { passive: true });

		const observer = new ResizeObserver(() => updateScrollState());
		observer.observe(el);
		if (tbl) observer.observe(tbl);

		return () => {
			el.removeEventListener("scroll", onScroll);
			observer.disconnect();
		};
	}, [updateScrollState]);

	const hasOverflow = scrollState.canScrollLeft || scrollState.canScrollRight;
	const headerGroups = table.getHeaderGroups();
	const rows = table.getRowModel().rows;

	return (
		<div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
			{hasOverflow && (
				<div className="px-3.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
					<span>
						Scroll horizontally to view all columns
						{headerGroups.some((group) =>
							group.headers.some(
								({ column }) =>
									column.id === "actions" && column.getIsPinned?.() === "end",
							),
						) && " — actions stay pinned on the right"}
					</span>
					<ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
				</div>
			)}

			<div className="relative">
				{scrollState.canScrollLeft && (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-y-0 left-0 z-15 w-5 bg-gradient-to-r from-slate-900/[0.06] dark:from-black/35 to-transparent"
					/>
				)}

				<div ref={scrollRef} className="overflow-x-auto admin-table-scroll">
					<table
						ref={tableRef}
						className={cn("w-full text-sm text-left", minTableWidthClass)}
					>
						<thead className="text-xs text-slate-500 dark:text-slate-400 uppercase bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
							{headerGroups.map((headerGroup) => (
								<tr key={headerGroup.id}>
									{headerGroup.headers.map((header) => {
										const pinned = header.column.getIsPinned?.() ?? false;
										const showEndShadow =
											pinned === "end" && scrollState.canScrollRight;
										const showStartShadow =
											pinned === "start" && scrollState.canScrollLeft;

										return (
											<th
												key={header.id}
												style={getPinnedCellStyle(header.column, true)}
												className={cn(
													"px-3.5 py-3 font-medium whitespace-nowrap",
													pinned && "bg-slate-50 dark:bg-slate-800",
													showEndShadow &&
														"border-l border-slate-200/80 dark:border-slate-700/80 shadow-[-8px_0_14px_-6px_rgba(15,23,42,0.14)] dark:shadow-[-8px_0_16px_-6px_rgba(0,0,0,0.5)]",
													showStartShadow &&
														"border-r border-slate-200/80 dark:border-slate-700/80 shadow-[8px_0_14px_-6px_rgba(15,23,42,0.14)] dark:shadow-[8px_0_16px_-6px_rgba(0,0,0,0.5)]",
												)}
											>
												{header.isPlaceholder
													? null
													: flexRender(
															header.column.columnDef.header as never,
															header.getContext() as never,
														)}
											</th>
										);
									})}
								</tr>
							))}
						</thead>
						<tbody className="divide-y divide-slate-200 dark:divide-slate-800">
							{rows.length > 0 ? (
								rows.map((row) => (
									<tr
										key={row.id}
										className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
									>
										{(row.getVisibleCells?.() ?? row.getAllCells()).map(
											(cell) => {
												const pinned = cell.column.getIsPinned?.() ?? false;
												const showEndShadow =
													pinned === "end" && scrollState.canScrollRight;
												const showStartShadow =
													pinned === "start" && scrollState.canScrollLeft;

												return (
													<td
														key={cell.id}
														style={getPinnedCellStyle(cell.column, false)}
														className={cn(
															"px-3.5 py-3 align-middle",
															pinned &&
																"bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/95",
															showEndShadow &&
																"border-l border-slate-200/80 dark:border-slate-800 shadow-[-8px_0_14px_-6px_rgba(15,23,42,0.14)] dark:shadow-[-8px_0_16px_-6px_rgba(0,0,0,0.5)]",
															showStartShadow &&
																"border-r border-slate-200/80 dark:border-slate-800 shadow-[8px_0_14px_-6px_rgba(15,23,42,0.14)] dark:shadow-[8px_0_16px_-6px_rgba(0,0,0,0.5)]",
														)}
													>
														{flexRender(
															cell.column.columnDef.cell as never,
															cell.getContext() as never,
														)}
													</td>
												);
											},
										)}
									</tr>
								))
							) : (
								<tr>
									<td
										colSpan={Math.max(1, visibleColumnCount)}
										className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
									>
										{emptyMessage}
									</td>
								</tr>
							)}
						</tbody>
					</table>
				</div>
			</div>

			{footer}
		</div>
	);
}

export function AdminTablePagination({
	pageIndex,
	pageCount,
	canPreviousPage,
	canNextPage,
	onPreviousPage,
	onNextPage,
}: {
	pageIndex: number;
	pageCount: number;
	canPreviousPage: boolean;
	canNextPage: boolean;
	onPreviousPage: () => void;
	onNextPage: () => void;
}) {
	return (
		<div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between bg-slate-50/50 dark:bg-slate-900/50 gap-4">
			<div className="flex gap-2">
				<Button
					variant="outline"
					size="sm"
					onClick={onPreviousPage}
					disabled={!canPreviousPage}
				>
					Prev
				</Button>
				<Button
					variant="outline"
					size="sm"
					onClick={onNextPage}
					disabled={!canNextPage}
				>
					Next
				</Button>
			</div>
			<span className="text-sm font-medium text-slate-500 dark:text-slate-400 tracking-wider">
				PAGE {pageIndex + 1} / {Math.max(1, pageCount).toLocaleString()}
			</span>
		</div>
	);
}
