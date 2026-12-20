import { createServerFn } from "@tanstack/react-start";
import {
	and,
	count,
	eq,
	ilike,
	inArray,
	isNotNull,
	isNull,
	ne,
	or,
	sql,
} from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import {
	categories,
	productCategories,
	productErrorReports,
	productIngredients,
	productStores,
	products,
} from "#/db/app-schema";
import { escapeLikePattern } from "#/db/search-helpers";
import { sanitizeHighlightedAdditives } from "#/lib/additive-highlighting";
import {
	pageIndexSchema,
	pageSizeSchema,
	searchTextSchema,
} from "#/lib/input-limits";
import { cleanupProductImageUrls } from "#/lib/product-image.server";
import {
	invalidateCatalogCache,
	publicCatalogCache,
} from "#/lib/server-cache.server";
import { adminMiddleware } from "./auth-functions";
import { canViewProduct } from "./product-visibility.server";

const CATEGORIES_CACHE_TTL_MS = 5 * 60_000;
const PRODUCT_DETAILS_CACHE_TTL_MS = 60_000;

export const getCategories = createServerFn({
	method: "GET",
}).handler(async () =>
	publicCatalogCache.getOrSet(
		"categories:all",
		["catalog", "categories"],
		CATEGORIES_CACHE_TTL_MS,
		() => db.select().from(categories).orderBy(categories.name),
	),
);

const addProductSchema = z.object({
	barcode: z.string().optional(),
	name: z.string().min(1, "Name is required"),
	brand: z.string().min(1, "Brand is required"),
	categoryIds: z.array(z.string()).min(1, "At least one category is required"),
	ingredientIds: z.array(z.string()).optional(),
	score: z.enum(["gold", "silver", "bronze", "none"]).default("none"),
	status: z
		.enum(["pending_review", "approved", "rejected"])
		.default("pending_review"),
	rawIngredientsText: z.string().optional(),
	highlightedAdditives: z.array(z.string()).nullable().optional(),
	imageFrontUrl: z.string().optional(),
	imageFrontThumbhash: z.string().nullable().optional(),
	imageBackUrl: z.string().optional(),
	imageBackThumbhash: z.string().nullable().optional(),
	storeIds: z.array(z.string()).optional(),
});

export const addProduct = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof addProductSchema>) =>
		addProductSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;

		if (!data.storeIds || data.storeIds.length === 0) {
			throw new Error("At least one store is required.");
		}

		const highlightedAdditives =
			data.highlightedAdditives !== undefined
				? sanitizeHighlightedAdditives(data.highlightedAdditives)
				: undefined;

		const created = await db.transaction(async (tx) => {
			const [newProduct] = await tx
				.insert(products)
				.values({
					barcode: data.barcode || undefined,
					name: data.name,
					brand: data.brand,
					score: data.score,
					status: data.status,
					rawIngredientsText: data.rawIngredientsText || undefined,
					...(highlightedAdditives !== undefined
						? { highlightedAdditives }
						: {}),
					imageFrontUrl: data.imageFrontUrl || undefined,
					imageFrontThumbhash: data.imageFrontUrl
						? (data.imageFrontThumbhash ?? null)
						: null,
					imageBackUrl: data.imageBackUrl || undefined,
					imageBackThumbhash: data.imageBackUrl
						? (data.imageBackThumbhash ?? null)
						: null,
					submittedById: session.user.id,
				})
				.returning();

			const junctionInserts: Promise<unknown>[] = [];

			if (data.storeIds && data.storeIds.length > 0) {
				junctionInserts.push(
					tx.insert(productStores).values(
						data.storeIds.map((storeId) => ({
							productId: newProduct.id,
							storeId,
						})),
					),
				);
			}

			if (data.categoryIds && data.categoryIds.length > 0) {
				junctionInserts.push(
					tx.insert(productCategories).values(
						data.categoryIds.map((categoryId) => ({
							productId: newProduct.id,
							categoryId,
						})),
					),
				);
			}

			if (data.ingredientIds && data.ingredientIds.length > 0) {
				junctionInserts.push(
					tx.insert(productIngredients).values(
						data.ingredientIds.map((ingredientId) => ({
							productId: newProduct.id,
							ingredientId,
						})),
					),
				);
			}

			if (junctionInserts.length > 0) {
				await Promise.all(junctionInserts);
			}

			return newProduct;
		});

		invalidateCatalogCache();
		return created;
	});

const getProductsSchema = z.object({
	pageIndex: pageIndexSchema,
	pageSize: pageSizeSchema,
	globalFilter: searchTextSchema.optional(),
	statusFilter: z.string().optional(),
	storeFilter: z.string().optional(),
	additivesFilter: z.string().optional(),
	reportsFilter: z.enum(["all", "has_open"]).optional(),
});

export const getAllProducts = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof getProductsSchema>) =>
		getProductsSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const {
			pageIndex,
			pageSize,
			globalFilter,
			statusFilter,
			storeFilter,
			additivesFilter,
			reportsFilter,
		} = data;
		const offset = pageIndex * pageSize;

		const whereConditions = [];

		if (statusFilter && statusFilter !== "all") {
			whereConditions.push(eq(products.status, statusFilter as any));
		}

		if (additivesFilter === "unreviewed") {
			whereConditions.push(isNull(products.highlightedAdditives));
		} else if (additivesFilter === "reviewed") {
			whereConditions.push(isNotNull(products.highlightedAdditives));
		}

		if (reportsFilter === "has_open") {
			whereConditions.push(
				sql`EXISTS (
					SELECT 1 FROM ${productErrorReports}
					WHERE ${productErrorReports.productId} = ${products.id}
					AND ${productErrorReports.status} = 'open'
				)`,
			);
		}

		if (storeFilter && storeFilter !== "all") {
			if (storeFilter === "missing") {
				whereConditions.push(
					sql`NOT EXISTS (
						SELECT 1 FROM ${productStores} 
						WHERE ${productStores.productId} = ${products.id}
					)`,
				);
			} else {
				whereConditions.push(
					sql`EXISTS (
						SELECT 1 FROM ${productStores} 
						WHERE ${productStores.productId} = ${products.id} 
						AND ${productStores.storeId} = ${storeFilter}
					)`,
				);
			}
		}

		const trimmedGlobalFilter = globalFilter?.trim();
		if (trimmedGlobalFilter) {
			const pattern = `%${escapeLikePattern(trimmedGlobalFilter)}%`;
			whereConditions.push(
				or(ilike(products.name, pattern), ilike(products.brand, pattern)),
			);
		}

		const whereClause =
			whereConditions.length > 0 ? and(...whereConditions) : undefined;

		const [productRows, [{ totalCount }]] = await Promise.all([
			db
				.select({
					id: products.id,
					createdAt: products.createdAt,
				})
				.from(products)
				.where(whereClause)
				.orderBy(products.createdAt)
				.limit(pageSize)
				.offset(offset),
			db
				.select({ totalCount: count(products.id) })
				.from(products)
				.where(whereClause),
		]);

		if (productRows.length === 0) {
			return {
				data: [],
				rowCount: totalCount,
			};
		}

		const productIds = productRows.map((p) => p.id);

		const [fullProducts, openReportCountRows] = await Promise.all([
			db.query.products.findMany({
				where: inArray(products.id, productIds),
				with: {
					productCategories: {
						with: { category: true },
					},
					productStores: {
						with: { store: true },
					},
				},
				orderBy: (products, { asc }) => [asc(products.createdAt)],
			}),
			db
				.select({
					productId: productErrorReports.productId,
					openCount: count(productErrorReports.id),
				})
				.from(productErrorReports)
				.where(
					and(
						inArray(productErrorReports.productId, productIds),
						eq(productErrorReports.status, "open"),
					),
				)
				.groupBy(productErrorReports.productId),
		]);

		const openReportCountMap = new Map(
			openReportCountRows.map((row) => [row.productId, Number(row.openCount)]),
		);

		const sortedProducts = productRows
			.map((pr) => fullProducts.find((fp) => fp.id === pr.id)!)
			.filter(Boolean);

		return {
			data: sortedProducts.map((p) => ({
				product: p,
				categories:
					p.productCategories?.map((pc) => pc.category).filter(Boolean) || [],
				stores: p.productStores?.map((ps) => ps.store).filter(Boolean) || [],
				openErrorReportsCount: openReportCountMap.get(p.id) ?? 0,
			})),
			rowCount: totalCount,
		};
	});

const productIdSchema = z.string().min(1);

export const getProductById = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.validator((productId: string) => productIdSchema.parse(productId))
	.handler(async ({ data: productId }) => {
		const product = await db.query.products.findFirst({
			where: eq(products.id, productId),
			with: {
				productStores: true,
				productCategories: true,
				productIngredients: true,
			},
		});
		return product;
	});

const updateProductSchema = z.object({
	id: z.string().min(1),
	barcode: z.string().optional(),
	name: z.string().min(1, "Name is required"),
	brand: z.string().min(1, "Brand is required"),
	categoryIds: z.array(z.string()).min(1, "At least one category is required"),
	ingredientIds: z.array(z.string()).optional(),
	score: z.enum(["gold", "silver", "bronze", "none"]).default("none"),
	status: z
		.enum(["pending_review", "approved", "rejected"])
		.default("pending_review"),
	rawIngredientsText: z.string().optional(),
	highlightedAdditives: z.array(z.string()).nullable().optional(),
	imageFrontUrl: z.string().nullable().optional(),
	imageFrontThumbhash: z.string().nullable().optional(),
	imageBackUrl: z.string().nullable().optional(),
	imageBackThumbhash: z.string().nullable().optional(),
	storeIds: z.array(z.string()).min(1, "At least one store is required"),
});

export const updateProduct = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof updateProductSchema>) =>
		updateProductSchema.parse(data),
	)
	.handler(async ({ data }) => {
		if (!data.storeIds || data.storeIds.length === 0) {
			throw new Error("At least one store is required.");
		}

		const existingProduct = await db.query.products.findFirst({
			where: eq(products.id, data.id),
			columns: {
				imageFrontUrl: true,
				imageBackUrl: true,
			},
		});

		const nextFrontUrl =
			data.imageFrontUrl !== undefined ? data.imageFrontUrl || null : undefined;
		const nextBackUrl =
			data.imageBackUrl !== undefined ? data.imageBackUrl || null : undefined;
		const frontUrlChanged =
			nextFrontUrl !== undefined &&
			nextFrontUrl !== (existingProduct?.imageFrontUrl ?? null);
		const backUrlChanged =
			nextBackUrl !== undefined &&
			nextBackUrl !== (existingProduct?.imageBackUrl ?? null);

		const nextFrontThumbhash =
			nextFrontUrl === null
				? null
				: data.imageFrontThumbhash !== undefined
					? data.imageFrontThumbhash
					: frontUrlChanged
						? null
						: undefined;
		const nextBackThumbhash =
			nextBackUrl === null
				? null
				: data.imageBackThumbhash !== undefined
					? data.imageBackThumbhash
					: backUrlChanged
						? null
						: undefined;

		const highlightedAdditives =
			data.highlightedAdditives !== undefined
				? sanitizeHighlightedAdditives(data.highlightedAdditives)
				: undefined;

		const updatedProduct = await db.transaction(async (tx) => {
			const [updated] = await tx
				.update(products)
				.set({
					barcode: data.barcode || undefined,
					name: data.name,
					brand: data.brand,
					score: data.score,
					status: data.status,
					rawIngredientsText: data.rawIngredientsText || undefined,
					...(highlightedAdditives !== undefined
						? { highlightedAdditives }
						: {}),
					...(nextFrontUrl !== undefined
						? { imageFrontUrl: nextFrontUrl }
						: {}),
					...(nextFrontThumbhash !== undefined
						? { imageFrontThumbhash: nextFrontThumbhash }
						: {}),
					...(nextBackUrl !== undefined ? { imageBackUrl: nextBackUrl } : {}),
					...(nextBackThumbhash !== undefined
						? { imageBackThumbhash: nextBackThumbhash }
						: {}),
				})
				.where(eq(products.id, data.id))
				.returning();

			const junctionDeletes: Promise<unknown>[] = [];
			if (data.storeIds !== undefined) {
				junctionDeletes.push(
					tx.delete(productStores).where(eq(productStores.productId, data.id)),
				);
			}
			if (data.categoryIds !== undefined) {
				junctionDeletes.push(
					tx
						.delete(productCategories)
						.where(eq(productCategories.productId, data.id)),
				);
			}
			if (data.ingredientIds !== undefined) {
				junctionDeletes.push(
					tx
						.delete(productIngredients)
						.where(eq(productIngredients.productId, data.id)),
				);
			}
			if (junctionDeletes.length > 0) {
				await Promise.all(junctionDeletes);
			}

			const junctionInserts: Promise<unknown>[] = [];
			if (data.storeIds !== undefined && data.storeIds.length > 0) {
				junctionInserts.push(
					tx.insert(productStores).values(
						data.storeIds.map((storeId) => ({
							productId: data.id,
							storeId,
						})),
					),
				);
			}
			if (data.categoryIds !== undefined && data.categoryIds.length > 0) {
				junctionInserts.push(
					tx.insert(productCategories).values(
						data.categoryIds.map((categoryId) => ({
							productId: data.id,
							categoryId,
						})),
					),
				);
			}
			if (data.ingredientIds !== undefined && data.ingredientIds.length > 0) {
				junctionInserts.push(
					tx.insert(productIngredients).values(
						data.ingredientIds.map((ingredientId) => ({
							productId: data.id,
							ingredientId,
						})),
					),
				);
			}
			if (junctionInserts.length > 0) {
				await Promise.all(junctionInserts);
			}

			return updated;
		});

		const oldUrlsToClean: string[] = [];
		if (frontUrlChanged && existingProduct?.imageFrontUrl) {
			oldUrlsToClean.push(existingProduct.imageFrontUrl);
		}
		if (backUrlChanged && existingProduct?.imageBackUrl) {
			oldUrlsToClean.push(existingProduct.imageBackUrl);
		}
		if (oldUrlsToClean.length > 0) {
			await cleanupProductImageUrls(oldUrlsToClean);
		}

		invalidateCatalogCache();
		return updatedProduct;
	});

export const getProductDetailsById = createServerFn({
	method: "GET",
})
	.validator((productId: string) => productIdSchema.parse(productId))
	.handler(async ({ data: productId }) => {
		const loadProduct = () =>
			db.query.products.findFirst({
				where: (products, { eq }) => eq(products.id, productId),
				columns: {
					submittedById: false,
				},
				with: {
					productCategories: {
						with: {
							category: {
								with: {
									parent: true,
								},
							},
						},
					},
					submittedBy: {
						columns: {
							name: true,
						},
					},
					productIngredients: {
						with: {
							ingredient: true,
						},
					},
					productStores: {
						with: {
							store: true,
						},
					},
				},
			});

		const cacheKey = `product:details:${productId}`;
		const product = await publicCatalogCache.getOrSet(
			cacheKey,
			["catalog", `product:${productId}`],
			PRODUCT_DETAILS_CACHE_TTL_MS,
			loadProduct,
			{ shouldCache: (result) => result?.status === "approved" },
		);

		if (product?.status === "approved") {
			return product;
		}

		if (!(await canViewProduct(product?.status)) || !product) {
			return null;
		}

		return product;
	});

const deleteProductSchema = z.object({
	id: z.string().min(1),
});

export const deleteProduct = createServerFn({
	method: "POST",
})
	.middleware([adminMiddleware])
	.validator((data: z.infer<typeof deleteProductSchema>) =>
		deleteProductSchema.parse(data),
	)
	.handler(async ({ data }) => {
		const [deleted] = await db
			.delete(products)
			.where(eq(products.id, data.id))
			.returning({
				imageFrontUrl: products.imageFrontUrl,
				imageBackUrl: products.imageBackUrl,
			});

		if (deleted) {
			await cleanupProductImageUrls([
				deleted.imageFrontUrl,
				deleted.imageBackUrl,
			]);
		}

		invalidateCatalogCache();
		return { success: true };
	});

export const getProductAlternatives = createServerFn({
	method: "GET",
})
	.validator((productId: string) => productIdSchema.parse(productId))
	.handler(async ({ data: productId }) => {
		const product = await db.query.products.findFirst({
			where: eq(products.id, productId),
			columns: {
				status: true,
			},
			with: {
				productCategories: {
					columns: {
						categoryId: true,
					},
					with: {
						category: {
							columns: {
								parentId: true,
							},
						},
					},
				},
			},
		});

		if (!(await canViewProduct(product?.status)) || !product) {
			return [];
		}

		if (!product.productCategories || product.productCategories.length === 0) {
			return [];
		}

		const subcategories = product.productCategories.filter(
			(pc) => pc.category && pc.category.parentId !== null,
		);

		const targetCategories =
			subcategories.length > 0 ? subcategories : product.productCategories;

		const categoryIds = targetCategories.map((pc) => pc.categoryId);

		const alternativesRows = await db
			.select({
				id: products.id,
				score: products.score,
			})
			.from(products)
			.innerJoin(
				productCategories,
				eq(products.id, productCategories.productId),
			)
			.where(
				and(
					eq(products.status, "approved"),
					inArray(productCategories.categoryId, categoryIds),
					ne(products.id, productId),
				),
			)
			.groupBy(products.id, products.score)
			.orderBy(products.score, sql`RANDOM()`)
			.limit(5);

		if (alternativesRows.length === 0) return [];

		const fullAlternatives = await db.query.products.findMany({
			where: inArray(
				products.id,
				alternativesRows.map((r) => r.id),
			),
			columns: {
				id: true,
				name: true,
				score: true,
				imageFrontUrl: true,
				imageFrontThumbhash: true,
			},
			with: {
				productStores: {
					columns: {},
					with: {
						store: {
							columns: {
								id: true,
								name: true,
								logoUrl: true,
							},
						},
					},
				},
				productIngredients: {
					columns: {
						ingredientId: true,
					},
				},
			},
		});

		const altById = new Map(fullAlternatives.map((fa) => [fa.id, fa]));
		const sortedAlternatives = alternativesRows.flatMap((row) => {
			const match = altById.get(row.id);
			return match ? [match] : [];
		});

		return sortedAlternatives.map((alt) => ({
			id: alt.id,
			name: alt.name,
			score: alt.score,
			imageFrontUrl: alt.imageFrontUrl,
			imageFrontThumbhash: alt.imageFrontThumbhash,
			storeName: alt.productStores?.[0]?.store?.name || null,
			stores: alt.productStores?.map((ps) => ps.store).filter(Boolean) || [],
			ingredientIds: alt.productIngredients?.map((pi) => pi.ingredientId) || [],
		}));
	});
