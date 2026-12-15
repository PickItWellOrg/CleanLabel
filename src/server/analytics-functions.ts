import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { count, desc, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "#/db";
import {
	categories,
	productErrorReports,
	productStoreSubmissions,
	products,
	stores,
	userAppInstalls,
	userDailyActivity,
	userExcludedIngredients,
	userFavoriteProducts,
} from "#/db/app-schema";
import { user } from "#/db/auth-schema";
import { escapeLikePattern } from "#/db/search-helpers";
import { ANALYTICS_TIMEZONE } from "#/lib/analytics-client";
import { adminMiddleware, authMiddleware } from "./auth-functions";

const recordClientPresenceSchema = z.object({
	isStandalone: z.boolean(),
	isInstalled: z.boolean().default(false),
	platform: z.enum(["ios", "android", "desktop"]),
});

export const recordClientPresence = createServerFn({
	method: "POST",
})
	.middleware([authMiddleware])
	.validator((data: z.input<typeof recordClientPresenceSchema>) =>
		recordClientPresenceSchema.parse(data),
	)
	.handler(async ({ data, context }) => {
		const { session } = context;
		if (session.user.role !== "client") {
			return { recorded: false };
		}

		const activityDateExpr = sql`(NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date`;

		await db
			.insert(userDailyActivity)
			.values({
				userId: session.user.id,
				activityDate: activityDateExpr,
				usedStandalone: data.isStandalone,
			})
			.onConflictDoUpdate({
				target: [userDailyActivity.userId, userDailyActivity.activityDate],
				set: {
					usedStandalone: true,
					updatedAt: sql`NOW()`,
				},
				setWhere: sql`${userDailyActivity.usedStandalone} = false AND EXCLUDED.used_standalone = true`,
			});

		if (data.isStandalone || data.isInstalled) {
			if (data.isStandalone) {
				await db
					.insert(userAppInstalls)
					.values({
						userId: session.user.id,
						platform: data.platform,
						lastStandaloneAt: sql`NOW()`,
					})
					.onConflictDoUpdate({
						target: userAppInstalls.userId,
						set: {
							lastStandaloneAt: sql`NOW()`,
							updatedAt: sql`NOW()`,
						},
					});
			} else {
				await db
					.insert(userAppInstalls)
					.values({
						userId: session.user.id,
						platform: data.platform,
						lastStandaloneAt: null,
					})
					.onConflictDoNothing({
						target: userAppInstalls.userId,
					});
			}
		}

		return { recorded: true };
	});

const adminUsersSchema = z.object({
	pageIndex: z.int().nonnegative(),
	search: z.string().trim().max(320),
});

// Keep names and email addresses out of request URLs.
export const getAdminUsers = createServerFn({ method: "POST" })
	.middleware([adminMiddleware])
	.validator((data: z.input<typeof adminUsersSchema>) =>
		adminUsersSchema.parse(data),
	)
	.handler(async ({ data: { pageIndex, search } }) => {
		setResponseHeader("Cache-Control", "private, no-store");
		const pageSize = 25;
		// Email signup uses the email prefix as a placeholder until onboarding.
		const name = sql<string | null>`coalesce(
			nullif(trim(concat_ws(' ', ${user.firstName}, ${user.lastName})), ''),
			nullif(${user.name}, split_part(${user.email}, '@', 1))
		)`;
		const pattern = `%${escapeLikePattern(search)}%`;
		const filter = search
			? or(ilike(name, pattern), ilike(user.email, pattern))
			: undefined;
		const today = sql`(NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date`;

		const [rows, rowCount] = await Promise.all([
			db
				.select({
					id: user.id,
					name,
					email: user.email,
					role: user.role,
					createdAt: user.createdAt,
					lastLoginAt: user.lastLoginAt,
					daysSinceActivity: sql<number | null>`${today} - (
						SELECT max(${userDailyActivity.activityDate})
						FROM ${userDailyActivity}
						WHERE ${userDailyActivity.userId} = ${user.id}
							AND ${userDailyActivity.activityDate} <= ${today}
					)`,
				})
				.from(user)
				.where(filter)
				.orderBy(desc(user.createdAt), user.id)
				.limit(pageSize)
				.offset(pageIndex * pageSize),
			db.$count(user, filter),
		]);

		return { rows, rowCount, pageCount: Math.ceil(rowCount / pageSize) };
	});

export type DailyTrendPoint = {
	date: string;
	signups: number;
	activeUsers: number;
	standaloneActiveUsers: number;
	newInstalls: number;
};

export type AdminDashboardStats = {
	asOfDate: string;
	timezone: string;
	registeredUsers: {
		total: number;
		newLast7d: number;
		newLast30d: number;
		onboardedCount: number;
	};
	activeUsers: {
		dauToday: number;
		dauYesterday: number;
		wau7d: number;
		mau30d: number;
		activeStandalone30d: number;
	};
	appInstalls: {
		total: number;
		newLast7d: number;
		newLast30d: number;
		byPlatform: {
			ios: number;
			android: number;
			desktop: number;
		};
	};
	dailySeries: DailyTrendPoint[];
	catalogSnapshot: {
		approvedProductsTotal: number;
		approvedByScore: {
			gold: number;
			silver: number;
			bronze: number;
			none: number;
		};
		pendingReviewProducts: number;
		storesTotal: number;
		categoriesTotal: number;
		pendingStoreSubmissions: number;
		openErrorReports: number;
		usersWithFavorites: number;
		usersWithExcludedIngredients: number;
	};
};

export const getAdminDashboardStats = createServerFn({
	method: "GET",
})
	.middleware([adminMiddleware])
	.handler(async (): Promise<AdminDashboardStats> => {
		const [
			scalarCountsResult,
			userStatsResult,
			activeStatsResult,
			installStatsResult,
			dailySeriesResult,
			productBreakdownRows,
		] = await Promise.all([
			db.execute(sql<{
				as_of_date: string;
				stores_total: string;
				categories_total: string;
				pending_store_submissions: string;
				open_error_reports: string;
				users_with_favorites: string;
				users_with_excluded_ingredients: string;
			}>`
			SELECT
				TO_CHAR((NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date, 'YYYY-MM-DD') AS as_of_date,
				(SELECT COUNT(*) FROM ${stores}) AS stores_total,
				(SELECT COUNT(*) FROM ${categories}) AS categories_total,
				(SELECT COUNT(*) FROM ${productStoreSubmissions} WHERE status = 'pending_review') AS pending_store_submissions,
				(SELECT COUNT(*) FROM ${productErrorReports} WHERE status = 'open') AS open_error_reports,
				(
					SELECT COUNT(DISTINCT f.user_id)
					FROM ${userFavoriteProducts} f
					INNER JOIN ${user} u ON u.id = f.user_id
					WHERE u.role = 'client'
				) AS users_with_favorites,
				(
					SELECT COUNT(DISTINCT e.user_id)
					FROM ${userExcludedIngredients} e
					INNER JOIN ${user} u ON u.id = e.user_id
					WHERE u.role = 'client'
				) AS users_with_excluded_ingredients
		`),
			db.execute(sql<{
				total: string;
				new_last_7d: string;
				new_last_30d: string;
				onboarded_count: string;
			}>`
			WITH bounds AS (
				SELECT (NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date AS today
			)
			SELECT
				COUNT(*) AS total,
				COUNT(*) FILTER (
					WHERE (${user.createdAt} AT TIME ZONE ${ANALYTICS_TIMEZONE})::date >= (SELECT today - 6 FROM bounds)
				) AS new_last_7d,
				COUNT(*) FILTER (
					WHERE (${user.createdAt} AT TIME ZONE ${ANALYTICS_TIMEZONE})::date >= (SELECT today - 29 FROM bounds)
				) AS new_last_30d,
				COUNT(*) FILTER (WHERE ${user.hasCompletedOnboarding} = true) AS onboarded_count
			FROM ${user}
			WHERE ${user.role} = 'client'
		`),
			db.execute(sql<{
				dau_today: string;
				dau_yesterday: string;
				wau_7d: string;
				mau_30d: string;
				active_standalone_30d: string;
			}>`
			WITH bounds AS (
				SELECT (NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date AS today
			)
			SELECT
				COUNT(DISTINCT a.user_id) FILTER (WHERE a.activity_date = (SELECT today FROM bounds)) AS dau_today,
				COUNT(DISTINCT a.user_id) FILTER (WHERE a.activity_date = (SELECT today - 1 FROM bounds)) AS dau_yesterday,
				COUNT(DISTINCT a.user_id) FILTER (WHERE a.activity_date >= (SELECT today - 6 FROM bounds)) AS wau_7d,
				COUNT(DISTINCT a.user_id) FILTER (WHERE a.activity_date >= (SELECT today - 29 FROM bounds)) AS mau_30d,
				COUNT(DISTINCT a.user_id) FILTER (
					WHERE a.activity_date >= (SELECT today - 29 FROM bounds) AND a.used_standalone = true
				) AS active_standalone_30d
			FROM ${userDailyActivity} a
			INNER JOIN ${user} u ON u.id = a.user_id
			WHERE u.role = 'client'
				AND a.activity_date >= (SELECT today - 29 FROM bounds)
		`),
			db.execute(sql<{
				total: string;
				new_last_7d: string;
				new_last_30d: string;
				ios: string;
				android: string;
				desktop: string;
			}>`
			WITH bounds AS (
				SELECT (NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date AS today
			)
			SELECT
				COUNT(*) AS total,
				COUNT(*) FILTER (
					WHERE (i.first_installed_at AT TIME ZONE ${ANALYTICS_TIMEZONE})::date >= (SELECT today - 6 FROM bounds)
				) AS new_last_7d,
				COUNT(*) FILTER (
					WHERE (i.first_installed_at AT TIME ZONE ${ANALYTICS_TIMEZONE})::date >= (SELECT today - 29 FROM bounds)
				) AS new_last_30d,
				COUNT(*) FILTER (WHERE i.platform = 'ios') AS ios,
				COUNT(*) FILTER (WHERE i.platform = 'android') AS android,
				COUNT(*) FILTER (WHERE i.platform = 'desktop') AS desktop
			FROM ${userAppInstalls} i
			INNER JOIN ${user} u ON u.id = i.user_id
			WHERE u.role = 'client'
		`),
			db.execute(sql<{
				day: string;
				signups: string;
				active_users: string;
				standalone_active_users: string;
				new_installs: string;
			}>`
			WITH bounds AS (
				SELECT
					(NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date AS today,
					((NOW() AT TIME ZONE ${ANALYTICS_TIMEZONE})::date - 30)::timestamp AS window_start_ts
			),
			days AS (
				SELECT generate_series(
					(SELECT today - 29 FROM bounds),
					(SELECT today FROM bounds),
					interval '1 day'
				)::date AS day
			),
			signups_by_day AS (
				SELECT
					(u.created_at AT TIME ZONE ${ANALYTICS_TIMEZONE})::date AS day,
					COUNT(*) AS cnt
				FROM ${user} u
				WHERE u.role = 'client'
					AND u.created_at >= (SELECT window_start_ts FROM bounds)
					AND (u.created_at AT TIME ZONE ${ANALYTICS_TIMEZONE})::date >= (SELECT today - 29 FROM bounds)
				GROUP BY 1
			),
			activity_by_day AS (
				SELECT
					a.activity_date AS day,
					COUNT(DISTINCT a.user_id) AS active_cnt,
					COUNT(DISTINCT a.user_id) FILTER (WHERE a.used_standalone = true) AS standalone_cnt
				FROM ${userDailyActivity} a
				INNER JOIN ${user} u ON u.id = a.user_id
				WHERE u.role = 'client'
					AND a.activity_date >= (SELECT today - 29 FROM bounds)
				GROUP BY 1
			),
			installs_by_day AS (
				SELECT
					(i.first_installed_at AT TIME ZONE ${ANALYTICS_TIMEZONE})::date AS day,
					COUNT(*) AS cnt
				FROM ${userAppInstalls} i
				INNER JOIN ${user} u ON u.id = i.user_id
				WHERE u.role = 'client'
					AND i.first_installed_at >= (SELECT window_start_ts FROM bounds)
					AND (i.first_installed_at AT TIME ZONE ${ANALYTICS_TIMEZONE})::date >= (SELECT today - 29 FROM bounds)
				GROUP BY 1
			)
			SELECT
				TO_CHAR(d.day, 'YYYY-MM-DD') AS day,
				COALESCE(s.cnt, 0) AS signups,
				COALESCE(a.active_cnt, 0) AS active_users,
				COALESCE(a.standalone_cnt, 0) AS standalone_active_users,
				COALESCE(i.cnt, 0) AS new_installs
			FROM days d
			LEFT JOIN signups_by_day s ON s.day = d.day
			LEFT JOIN activity_by_day a ON a.day = d.day
			LEFT JOIN installs_by_day i ON i.day = d.day
			ORDER BY d.day ASC
		`),
			db
				.select({
					status: products.status,
					score: products.score,
					count: count(),
				})
				.from(products)
				.groupBy(products.status, products.score),
		]);

		const scalarRow = (scalarCountsResult.rows[0] ?? {}) as Record<
			string,
			unknown
		>;
		const asOfDate = String(scalarRow.as_of_date ?? "");

		const userRow = (userStatsResult.rows[0] ?? {}) as Record<string, unknown>;
		const activeRow = (activeStatsResult.rows[0] ?? {}) as Record<
			string,
			unknown
		>;
		const installRow = (installStatsResult.rows[0] ?? {}) as Record<
			string,
			unknown
		>;

		const approvedByScore = {
			gold: 0,
			silver: 0,
			bronze: 0,
			none: 0,
		};
		let approvedProductsTotal = 0;
		let pendingReviewProducts = 0;
		for (const row of productBreakdownRows) {
			const cnt = Number(row.count ?? 0);
			if (row.status === "approved") {
				approvedByScore[row.score] = cnt;
				approvedProductsTotal += cnt;
			} else if (row.status === "pending_review") {
				pendingReviewProducts += cnt;
			}
		}

		const dailySeries: DailyTrendPoint[] = dailySeriesResult.rows.map((row) => {
			const r = row as Record<string, unknown>;
			return {
				date: String(r.day ?? ""),
				signups: Number(r.signups ?? 0),
				activeUsers: Number(r.active_users ?? 0),
				standaloneActiveUsers: Number(r.standalone_active_users ?? 0),
				newInstalls: Number(r.new_installs ?? 0),
			};
		});

		return {
			asOfDate,
			timezone: ANALYTICS_TIMEZONE,
			registeredUsers: {
				total: Number(userRow.total ?? 0),
				newLast7d: Number(userRow.new_last_7d ?? 0),
				newLast30d: Number(userRow.new_last_30d ?? 0),
				onboardedCount: Number(userRow.onboarded_count ?? 0),
			},
			activeUsers: {
				dauToday: Number(activeRow.dau_today ?? 0),
				dauYesterday: Number(activeRow.dau_yesterday ?? 0),
				wau7d: Number(activeRow.wau_7d ?? 0),
				mau30d: Number(activeRow.mau_30d ?? 0),
				activeStandalone30d: Number(activeRow.active_standalone_30d ?? 0),
			},
			appInstalls: {
				total: Number(installRow.total ?? 0),
				newLast7d: Number(installRow.new_last_7d ?? 0),
				newLast30d: Number(installRow.new_last_30d ?? 0),
				byPlatform: {
					ios: Number(installRow.ios ?? 0),
					android: Number(installRow.android ?? 0),
					desktop: Number(installRow.desktop ?? 0),
				},
			},
			dailySeries,
			catalogSnapshot: {
				approvedProductsTotal,
				approvedByScore,
				pendingReviewProducts,
				storesTotal: Number(scalarRow.stores_total ?? 0),
				categoriesTotal: Number(scalarRow.categories_total ?? 0),
				pendingStoreSubmissions: Number(
					scalarRow.pending_store_submissions ?? 0,
				),
				openErrorReports: Number(scalarRow.open_error_reports ?? 0),
				usersWithFavorites: Number(scalarRow.users_with_favorites ?? 0),
				usersWithExcludedIngredients: Number(
					scalarRow.users_with_excluded_ingredients ?? 0,
				),
			},
		};
	});
