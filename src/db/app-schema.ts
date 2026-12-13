import { relations, sql } from "drizzle-orm";
import {
	boolean,
	date,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export const productScoreEnum = pgEnum("product_score", [
	"gold",
	"silver",
	"bronze",
	"none",
]);
export const productStatusEnum = pgEnum("product_status", [
	"pending_review",
	"approved",
	"rejected",
]);
export const appInstallPlatformEnum = pgEnum("app_install_platform", [
	"ios",
	"android",
	"desktop",
]);
export const productErrorReportStatusEnum = pgEnum(
	"product_error_report_status",
	["open", "resolved", "dismissed"],
);
export const emailSuppressionReasonEnum = pgEnum("email_suppression_reason", [
	"bounced",
	"complained",
]);

export const categories = pgTable(
	"categories",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		name: text("name").notNull(),
		iconUrl: text("icon_url"),
		parentId: text("parent_id").references((): any => categories.id, {
			onDelete: "restrict",
		}),
	},
	(t) => [
		index("categories_parent_id_idx").on(t.parentId),
		index("categories_name_trgm_idx").using(
			"gin",
			sql`public.immutable_unaccent(${t.name}) gin_trgm_ops`,
		),
	],
);

export const stores = pgTable("stores", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	name: text("name").notNull(),
	logoUrl: text("logo_url"),
});

export const products = pgTable(
	"products",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		barcode: text("barcode").unique(),
		name: text("name").notNull(),
		brand: text("brand").notNull(),
		score: productScoreEnum("score").default("none").notNull(),
		imageFrontUrl: text("image_front_url"),
		imageFrontThumbhash: text("image_front_thumbhash"),
		imageBackUrl: text("image_back_url"),
		imageBackThumbhash: text("image_back_thumbhash"),
		rawIngredientsText: text("raw_ingredients_text"),
		highlightedAdditives: jsonb("highlighted_additives").$type<string[]>(),
		status: productStatusEnum("status").default("approved").notNull(),
		offTags: jsonb("off_tags").$type<string[]>(),
		isReviewed: boolean("is_reviewed").default(false).notNull(),
		submittedById: text("submitted_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
		offIngredients: jsonb("off_ingredients").$type<string[]>(),
	},
	(t) => [
		index("products_approved_created_id_idx")
			.on(t.createdAt, t.id)
			.where(sql`${t.status} = 'approved'`),
		index("products_approved_score_created_id_idx")
			.on(t.score, t.createdAt, t.id)
			.where(sql`${t.status} = 'approved'`),
		index("products_status_created_idx").on(t.status, t.createdAt),
		index("products_submitted_by_id_idx")
			.on(t.submittedById)
			.where(sql`${t.submittedById} IS NOT NULL`),
		index("products_search_trgm_idx").using(
			"gin",
			sql`public.immutable_unaccent(${t.name} || ' ' || ${t.brand} || ' ' || coalesce(${t.rawIngredientsText}, '')) gin_trgm_ops`,
		),
	],
);

export const ingredients = pgTable("ingredients", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	name: text("name").notNull(),
	description: text("description"),
});

export const offCategoryMappings = pgTable("off_category_mappings", {
	offTag: text("off_tag").primaryKey(),
	categoryId: text("category_id")
		.notNull()
		.references(() => categories.id, { onDelete: "cascade" }),
});

export const unmappedOffTags = pgTable("unmapped_off_tags", {
	tag: text("tag").primaryKey(),
	occurrences: integer("occurrences").default(1).notNull(),
});

export const offIngredientMappings = pgTable("off_ingredient_mappings", {
	offTag: text("off_tag").primaryKey(),
	ingredientId: text("ingredient_id")
		.notNull()
		.references(() => ingredients.id, { onDelete: "cascade" }),
});

export const unmappedOffIngredients = pgTable("unmapped_off_ingredients", {
	tag: text("tag").primaryKey(),
	occurrences: integer("occurrences").default(1).notNull(),
});

// --- Junction Tables ---
export const userExcludedIngredients = pgTable(
	"user_excluded_ingredients",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		ingredientId: text("ingredient_id")
			.notNull()
			.references(() => ingredients.id, { onDelete: "cascade" }),
	},
	(t) => [primaryKey({ columns: [t.userId, t.ingredientId] })],
);

export const userFavoriteProducts = pgTable(
	"user_favorite_products",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		productId: text("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
	},
	(t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

export const productIngredients = pgTable(
	"product_ingredients",
	{
		productId: text("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		ingredientId: text("ingredient_id")
			.notNull()
			.references(() => ingredients.id, { onDelete: "cascade" }),
	},
	(t) => [
		primaryKey({ columns: [t.productId, t.ingredientId] }),
		index("product_ingredients_ingredient_product_idx").on(
			t.ingredientId,
			t.productId,
		),
	],
);

export const productStores = pgTable(
	"product_stores",
	{
		productId: text("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		storeId: text("store_id")
			.notNull()
			.references(() => stores.id, { onDelete: "cascade" }),
	},
	(t) => [
		primaryKey({ columns: [t.productId, t.storeId] }),
		index("product_stores_store_product_idx").on(t.storeId, t.productId),
	],
);

export const productCategories = pgTable(
	"product_categories",
	{
		productId: text("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		categoryId: text("category_id")
			.notNull()
			.references(() => categories.id, { onDelete: "restrict" }),
	},
	(t) => [
		primaryKey({ columns: [t.productId, t.categoryId] }),
		index("product_categories_category_product_idx").on(
			t.categoryId,
			t.productId,
		),
	],
);

export const productStoreSubmissions = pgTable(
	"product_store_submissions",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		productId: text("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		storeId: text("store_id").references(() => stores.id, {
			onDelete: "set null",
		}),
		otherStoreName: text("other_store_name"),
		proofImageUrl: text("proof_image_url").notNull(),
		submittedById: text("submitted_by_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		status: productStatusEnum("status").default("pending_review").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		reviewedAt: timestamp("reviewed_at"),
		reviewedById: text("reviewed_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
	},
	(t) => [
		index("product_store_submissions_status_created_idx").on(
			t.status,
			t.createdAt,
		),
		index("product_store_submissions_product_id_idx").on(t.productId),
		index("product_store_submissions_submitted_by_id_idx").on(t.submittedById),
	],
);

export const productErrorReports = pgTable(
	"product_error_reports",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		productId: text("product_id")
			.notNull()
			.references(() => products.id, { onDelete: "cascade" }),
		details: text("details").notNull(),
		submittedById: text("submitted_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		status: productErrorReportStatusEnum("status").default("open").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		reviewedAt: timestamp("reviewed_at"),
		reviewedById: text("reviewed_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
	},
	(t) => [
		uniqueIndex("product_error_reports_open_user_product_uidx")
			.on(t.productId, t.submittedById)
			.where(sql`${t.status} = 'open' AND ${t.submittedById} IS NOT NULL`),
		index("product_error_reports_product_status_idx").on(t.productId, t.status),
		index("product_error_reports_status_created_idx").on(t.status, t.createdAt),
	],
);

export const userDailyActivity = pgTable(
	"user_daily_activity",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		activityDate: date("activity_date", { mode: "string" }).notNull(),
		usedStandalone: boolean("used_standalone").default(false).notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.activityDate] }),
		index("user_daily_activity_date_idx").on(t.activityDate),
	],
);

export const userAppInstalls = pgTable(
	"user_app_installs",
	{
		userId: text("user_id")
			.primaryKey()
			.references(() => user.id, { onDelete: "cascade" }),
		platform: appInstallPlatformEnum("platform").notNull(),
		firstInstalledAt: timestamp("first_installed_at").defaultNow().notNull(),
		lastStandaloneAt: timestamp("last_standalone_at"),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(t) => [
		index("user_app_installs_first_installed_at_idx").on(t.firstInstalledAt),
	],
);

export const emailSuppressions = pgTable("email_suppressions", {
	email: text("email").primaryKey(),
	reason: emailSuppressionReasonEnum("reason").notNull(),
	resendEmailId: text("resend_email_id"),
	details: text("details"),
	createdAt: timestamp("created_at").defaultNow().notNull(),
	updatedAt: timestamp("updated_at")
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
});

export const emailDailyUsage = pgTable("email_daily_usage", {
	usageDate: date("usage_date", { mode: "string" }).primaryKey(),
	sentCount: integer("sent_count").default(0).notNull(),
	alertSentAt: timestamp("alert_sent_at"),
	updatedAt: timestamp("updated_at")
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
});

export const emailSendCooldowns = pgTable(
	"email_send_cooldowns",
	{
		email: text("email").notNull(),
		kind: text("kind").notNull(),
		lastSentAt: timestamp("last_sent_at").defaultNow().notNull(),
	},
	(t) => [primaryKey({ columns: [t.email, t.kind] })],
);

// --- Drizzle ORM Relations ---

export const productsRelations = relations(products, ({ one, many }) => ({
	submittedBy: one(user, {
		fields: [products.submittedById],
		references: [user.id],
	}),
	productIngredients: many(productIngredients),
	productStores: many(productStores),
	productCategories: many(productCategories),
	storeSubmissions: many(productStoreSubmissions),
	errorReports: many(productErrorReports),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
	productCategories: many(productCategories),
	offCategoryMappings: many(offCategoryMappings),
	parent: one(categories, {
		fields: [categories.parentId],
		references: [categories.id],
		relationName: "category_parent",
	}),
	subcategories: many(categories, {
		relationName: "category_parent",
	}),
}));

export const offCategoryMappingsRelations = relations(
	offCategoryMappings,
	({ one }) => ({
		category: one(categories, {
			fields: [offCategoryMappings.categoryId],
			references: [categories.id],
		}),
	}),
);

export const storesRelations = relations(stores, ({ many }) => ({
	productStores: many(productStores),
	storeSubmissions: many(productStoreSubmissions),
}));

export const ingredientsRelations = relations(ingredients, ({ many }) => ({
	productIngredients: many(productIngredients),
	offIngredientMappings: many(offIngredientMappings),
	userExcludedIngredients: many(userExcludedIngredients),
}));

export const offIngredientMappingsRelations = relations(
	offIngredientMappings,
	({ one }) => ({
		ingredient: one(ingredients, {
			fields: [offIngredientMappings.ingredientId],
			references: [ingredients.id],
		}),
	}),
);

export const productIngredientsRelations = relations(
	productIngredients,
	({ one }) => ({
		product: one(products, {
			fields: [productIngredients.productId],
			references: [products.id],
		}),
		ingredient: one(ingredients, {
			fields: [productIngredients.ingredientId],
			references: [ingredients.id],
		}),
	}),
);

export const productStoresRelations = relations(productStores, ({ one }) => ({
	product: one(products, {
		fields: [productStores.productId],
		references: [products.id],
	}),
	store: one(stores, {
		fields: [productStores.storeId],
		references: [stores.id],
	}),
}));

export const userExcludedIngredientsRelations = relations(
	userExcludedIngredients,
	({ one }) => ({
		user: one(user, {
			fields: [userExcludedIngredients.userId],
			references: [user.id],
		}),
		ingredient: one(ingredients, {
			fields: [userExcludedIngredients.ingredientId],
			references: [ingredients.id],
		}),
	}),
);

export const productCategoriesRelations = relations(
	productCategories,
	({ one }) => ({
		product: one(products, {
			fields: [productCategories.productId],
			references: [products.id],
		}),
		category: one(categories, {
			fields: [productCategories.categoryId],
			references: [categories.id],
		}),
	}),
);

export const userFavoriteProductsRelations = relations(
	userFavoriteProducts,
	({ one }) => ({
		user: one(user, {
			fields: [userFavoriteProducts.userId],
			references: [user.id],
		}),
		product: one(products, {
			fields: [userFavoriteProducts.productId],
			references: [products.id],
		}),
	}),
);

export const productStoreSubmissionsRelations = relations(
	productStoreSubmissions,
	({ one }) => ({
		product: one(products, {
			fields: [productStoreSubmissions.productId],
			references: [products.id],
		}),
		store: one(stores, {
			fields: [productStoreSubmissions.storeId],
			references: [stores.id],
		}),
		submittedBy: one(user, {
			fields: [productStoreSubmissions.submittedById],
			references: [user.id],
			relationName: "store_submission_submitter",
		}),
		reviewedBy: one(user, {
			fields: [productStoreSubmissions.reviewedById],
			references: [user.id],
			relationName: "store_submission_reviewer",
		}),
	}),
);

export const userDailyActivityRelations = relations(
	userDailyActivity,
	({ one }) => ({
		user: one(user, {
			fields: [userDailyActivity.userId],
			references: [user.id],
		}),
	}),
);

export const userAppInstallsRelations = relations(
	userAppInstalls,
	({ one }) => ({
		user: one(user, {
			fields: [userAppInstalls.userId],
			references: [user.id],
		}),
	}),
);

export const productErrorReportsRelations = relations(
	productErrorReports,
	({ one }) => ({
		product: one(products, {
			fields: [productErrorReports.productId],
			references: [products.id],
		}),
		submittedBy: one(user, {
			fields: [productErrorReports.submittedById],
			references: [user.id],
			relationName: "error_report_submitter",
		}),
		reviewedBy: one(user, {
			fields: [productErrorReports.reviewedById],
			references: [user.id],
			relationName: "error_report_reviewer",
		}),
	}),
);
