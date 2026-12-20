import { createServerFn } from "@tanstack/react-start";
import { and, count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import { productErrorReports, products } from "#/db/app-schema";
import { escapeLikePattern } from "#/db/search-helpers";
import { pageIndexSchema, searchTextSchema } from "#/lib/input-limits";
import { adminMiddleware, authMiddleware } from "./auth-functions";
import { approvedProduct } from "./product-visibility.server";

function isUniqueViolationError(error: unknown): boolean {
	if (!error || typeof error !== "object") return false;
	const err = error as { code?: unknown; cause?: { code?: unknown } };
	return err.code === "23505" || err.cause?.code === "23505";
}

const submitProductErrorReportSchema = z.object({
	productId: z.string().min(1),
	details: z.string().trim().min(1).max(2000),
});

export const submitProductErrorReport = createServerFn({
	method: "POST",
})
	.middleware([authMiddleware])
	.validator((data: z.input<typeof submitProductErrorReportSchema>) =>
		submitProductErrorReportSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		const product = await db.query.products.findFirst({
			where: approvedProduct(data.productId),
			columns: { id: true },
		});

		if (!product) {
			throw new Error("Product not found");
		}

		try {
			const [report] = await db
				.insert(productErrorReports)
				.values({
					productId: data.productId,
					details: data.details,
					submittedById: session.user.id,
					status: "open",
				})
				.returning();

			return { status: "created" as const, report };
		} catch (error) {
			if (isUniqueViolationError(error)) {
				return { status: "already_open" as const };
			}
			throw error;
		}
	});

const productIdSchema = z.string().min(1);

export const getMyOpenProductErrorReport = createServerFn({
	method: "GET",
})
	.middleware([authMiddleware])
	.validator((productId: string) => productIdSchema.parse(productId))
	.handler(async ({ data: productId, context }) => {
		const { session } = context;

		const [existing] = await db
			.select({
				id: productErrorReports.id,
				createdAt: productErrorReports.createdAt,
			})
			.from(productErrorReports)
			.where(
				and(
					eq(productErrorReports.productId, productId),
					eq(productErrorReports.submittedById, session.user.id),
					eq(productErrorReports.status, "open"),
				),
			)
			.limit(1);

		return {
			hasOpenReport: Boolean(existing),
			createdAt: existing?.createdAt ?? null,
		};
	});

const getProductErrorReportsSchema = z.object({
	pageIndex: pageIndexSchema,
	pageSize: z.number().int().min(1).max(100).default(10),
	status: z.enum(["open", "resolved", "dismissed", "all"]).default("open"),
	globalFilter: searchTextSchema.optional(),
});

export const getProductErrorReports = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof getProductErrorReportsSchema>) =>
		getProductErrorReportsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const { pageIndex, pageSize, status, globalFilter } = data;
		const offset = pageIndex * pageSize;

		const whereConditions = [];

		if (status !== "all") {
			whereConditions.push(eq(productErrorReports.status, status));
		}

		const trimmedGlobalFilter = globalFilter?.trim();
		if (trimmedGlobalFilter) {
			const pattern = `%${escapeLikePattern(trimmedGlobalFilter)}%`;
			whereConditions.push(
				or(
					ilike(productErrorReports.details, pattern),
					ilike(products.name, pattern),
					ilike(products.brand, pattern),
				),
			);
		}

		const whereClause =
			whereConditions.length > 0 ? and(...whereConditions) : undefined;

		const [reportRows, [{ totalCount }]] = await Promise.all([
			db
				.select({
					id: productErrorReports.id,
				})
				.from(productErrorReports)
				.innerJoin(products, eq(productErrorReports.productId, products.id))
				.where(whereClause)
				.orderBy(
					desc(productErrorReports.createdAt),
					desc(productErrorReports.id),
				)
				.limit(pageSize)
				.offset(offset),
			db
				.select({ totalCount: count(productErrorReports.id) })
				.from(productErrorReports)
				.innerJoin(products, eq(productErrorReports.productId, products.id))
				.where(whereClause),
		]);

		if (reportRows.length === 0) {
			return {
				data: [],
				rowCount: totalCount,
			};
		}

		const ids = reportRows.map((row) => row.id);
		const fullReports = await db.query.productErrorReports.findMany({
			where: inArray(productErrorReports.id, ids),
			with: {
				product: {
					columns: {
						id: true,
						name: true,
						brand: true,
						imageFrontUrl: true,
						imageFrontThumbhash: true,
						status: true,
					},
				},
				submittedBy: {
					columns: {
						id: true,
						name: true,
						email: true,
					},
				},
				reviewedBy: {
					columns: {
						id: true,
						name: true,
						email: true,
					},
				},
			},
		});

		const reportMap = new Map(fullReports.map((report) => [report.id, report]));
		const sortedReports = ids
			.map((id) => reportMap.get(id))
			.filter((report): report is NonNullable<typeof report> =>
				Boolean(report),
			);

		return {
			data: sortedReports,
			rowCount: totalCount,
		};
	});

export const getOpenErrorReportsCount = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.handler(async () => {
		const [result] = await db
			.select({ value: count() })
			.from(productErrorReports)
			.where(eq(productErrorReports.status, "open"));

		return { count: Number(result?.value ?? 0) };
	});

export const getOpenErrorReportsForProduct = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((productId: string) => productIdSchema.parse(productId))
	.handler(async ({ data: productId }) => {
		return await db.query.productErrorReports.findMany({
			where: and(
				eq(productErrorReports.productId, productId),
				eq(productErrorReports.status, "open"),
			),
			orderBy: [desc(productErrorReports.createdAt)],
			with: {
				submittedBy: {
					columns: {
						id: true,
						name: true,
						email: true,
					},
				},
			},
		});
	});

const updateProductErrorReportStatusSchema = z.object({
	reportId: z.string().min(1),
	status: z.enum(["open", "resolved", "dismissed"]),
});

export const updateProductErrorReportStatus = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof updateProductErrorReportStatusSchema>) =>
		updateProductErrorReportStatusSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		const updateValues =
			data.status === "open"
				? {
						status: "open" as const,
						reviewedAt: null,
						reviewedById: null,
					}
				: {
						status: data.status,
						reviewedAt: new Date(),
						reviewedById: session.user.id,
					};

		try {
			const updated = await db
				.update(productErrorReports)
				.set(updateValues)
				.where(eq(productErrorReports.id, data.reportId))
				.returning({ id: productErrorReports.id });

			if (updated.length === 0) {
				throw new Error("Error report not found");
			}

			return { status: "updated" as const };
		} catch (error) {
			if (isUniqueViolationError(error)) {
				return { status: "conflict_open_exists" as const };
			}
			throw error;
		}
	});
