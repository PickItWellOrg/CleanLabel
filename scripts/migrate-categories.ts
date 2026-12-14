import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as appSchema from "../src/db/app-schema";

const { Pool } = pg;

export const NEW_CATEGORY_TAXONOMY: Record<string, readonly string[]> = {
	"Cereale, paste și panificație": [
		"Paste, orez și leguminoase uscate",
		"Pâine și panificație",
		"Cereale pentru micul dejun",
		"Făină și ingrediente pentru copt",
	],
	"Lactate și alternative": [
		"Iaurt și lactate fermentate",
		"Brânzeturi",
		"Unt, margarină și smântână",
		"Alternative vegetale (lapte, iaurt, brânză)",
	],
	"Sosuri și tartinabile": [
		"Ketchup și sosuri de roșii",
		"Maioneze, muștar și dressinguri",
		"Sosuri pentru gătit",
		"Creme tartinabile sărate (pateuri, icre, humus, zacuscă)",
	],
	"Gustări și dulciuri": [
		"Biscuiți, prăjituri și batoane",
		"Ciocolată și bomboane",
		"Chipsuri și gustări sărate",
		"Nuci, semințe și fructe uscate",
		"Gemuri, miere și creme dulci",
		"Deserturi dulci",
	],
	Băuturi: [
		"Sucuri și băuturi din fructe",
		"Răcoritoare și ape aromatizate",
		"Ceai și cafea",
		"Siropuri și concentrate",
	],
	"Ingrediente pentru gătit": [
		"Uleiuri, grăsimi și oțeturi",
		"Sare, condimente și ierburi aromatice",
		"Zahăr și îndulcitori",
		"Cuburi și supe concentrate",
	],
	"Conserve, Mâncăruri Semipreparate/Congelate": [
		"Legume/Fructe conservate sau Congelate",
		"Mâncăruri semipreparate",
	],
	"Carne și mezeluri": ["Semipreparate din carne", "Mezeluri"],
	"Alimente pentru copii": [
		"Piureuri și gustări pentru copii",
		"Cereale și lapte pentru bebeluși",
	],
};

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultMapPath = resolve(
	projectRoot,
	"scripts/category-migration-map.json",
);

type CategoryRow = typeof appSchema.categories.$inferSelect;

type NearMatch = {
	expectedName: string;
	expectedParentName: string | null;
	existingId: string;
	existingName: string;
	existingParentId: string | null;
};

type ResolvedTaxonomy = {
	mainByName: Map<string, CategoryRow>;
	subByParentAndName: Map<string, Map<string, CategoryRow>>;
	canonicalIds: Set<string>;
	missingMain: string[];
	missingSubs: Array<{ mainName: string; subName: string }>;
	nearMatches: NearMatch[];
};

type ProductExportEntry = {
	productId: string;
	barcode: string | null;
	name: string;
	brand: string;
	status: string;
	rawIngredientsSnippet: string | null;
	currentCategories: string[];
	targetMainCategory: string;
	targetSubcategories: string[];
};

type MigrationMapFile = {
	generatedAt: string;
	targetDatabase: string;
	totalProducts: number;
	referenceTaxonomy: Record<string, readonly string[]>;
	products: ProductExportEntry[];
};

function printHelp(): void {
	console.log(`Category Migration CLI (dry-run by default for mutating commands)

Usage:
  pnpm db:categories <command> [options]
  npm run db:categories -- <command> [options]

Commands:
  seed [--apply]
      Check or upsert the 9 canonical main categories and 32 subcategories.

  export [--out <path>]
      Export all products and their current categories to JSON.
      Default output: scripts/category-migration-map.json

  apply-products [--file <path>] [--apply] [--allow-partial]
      Validate and apply product category mappings from JSON.
      Inserts BOTH the Main Category ID and selected Subcategory IDs into
      product_categories so ProductForm stays consistent.
      Default input: scripts/category-migration-map.json

  cleanup [--apply] [--keep-uncategorized]
      Verify no products remain on old categories, then delete old
      subcategories first and old main categories second.
      (--keep-uncategorized preserves the "Uncategorized" category if present.)

  --help, -h
      Show this help message.

Environment:
  Uses DATABASE_URL_UNPOOLED or DATABASE_URL if already set in the shell;
  otherwise loads .env.local then .env from the project root.
`);
}

function normalizeName(name: string): string {
	return name
		.trim()
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/\s+/g, " ");
}

function truncateText(text: string | null, maxLength = 200): string | null {
	if (!text) return null;
	const collapsed = text.replace(/\s+/g, " ").trim();
	if (collapsed.length <= maxLength) return collapsed;
	return `${collapsed.slice(0, maxLength - 3)}...`;
}

function parseFlagValue(args: string[], flag: string): string | undefined {
	const eqPrefix = `${flag}=`;
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === flag) {
			const next = args[i + 1];
			if (!next || next.startsWith("--")) {
				throw new Error(`Missing value for ${flag}`);
			}
			return next;
		}
		if (arg.startsWith(eqPrefix)) {
			const val = arg.slice(eqPrefix.length);
			if (!val) {
				throw new Error(`Missing value for ${flag}`);
			}
			return val;
		}
	}
	return undefined;
}

function assertKnownFlags(args: string[], allowedFlags: Set<string>): void {
	const valueFlags = new Set(["--out", "--file"]);
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (!arg.startsWith("-")) {
			throw new Error(`Unexpected positional argument: ${arg}`);
		}
		const flagName = arg.includes("=") ? arg.slice(0, arg.indexOf("=")) : arg;
		if (!allowedFlags.has(flagName)) {
			throw new Error(`Unknown option: ${flagName}`);
		}
		if (valueFlags.has(flagName) && !arg.includes("=")) {
			i++;
		}
	}
}

async function createDbConnection() {
	const hasShellDbEnv = Boolean(
		process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
	);

	if (!hasShellDbEnv) {
		const { config } = await import("dotenv");
		const envLocalPath = resolve(projectRoot, ".env.local");
		const envPath = resolve(projectRoot, ".env");
		const pathsToLoad: string[] = [];
		if (existsSync(envLocalPath)) pathsToLoad.push(envLocalPath);
		if (existsSync(envPath)) pathsToLoad.push(envPath);
		if (pathsToLoad.length > 0) {
			config({ path: pathsToLoad, quiet: true });
		}
	}

	const connectionString =
		process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

	if (!connectionString) {
		throw new Error(
			"Missing DATABASE_URL_UNPOOLED or DATABASE_URL environment variable.",
		);
	}

	let target = "database";
	let isPooler = false;

	try {
		const parsedUrl = new URL(connectionString);
		target = `${parsedUrl.host}${parsedUrl.pathname}`;
		isPooler = parsedUrl.host.includes("-pooler");
	} catch {
		// Keep generic target label if URL parsing fails so credentials are never logged.
	}

	console.log(`Target database: ${target}`);
	if (isPooler) {
		console.warn(
			"Warning: connection string uses a pooled (-pooler) host; Neon direct connection (DATABASE_URL_UNPOOLED) is recommended for transactional scripts.",
		);
	}

	const pool = new Pool({ connectionString, max: 1 });
	const db = drizzle(pool, { schema: appSchema });

	return { pool, db, target };
}

function resolveCanonicalCategories(allRows: CategoryRow[]): ResolvedTaxonomy {
	const mainByName = new Map<string, CategoryRow>();
	const subByParentAndName = new Map<string, Map<string, CategoryRow>>();
	const canonicalIds = new Set<string>();
	const missingMain: string[] = [];
	const missingSubs: Array<{ mainName: string; subName: string }> = [];
	const nearMatches: NearMatch[] = [];

	const topLevelRows = allRows.filter((row) => row.parentId === null);

	for (const mainName of Object.keys(NEW_CATEGORY_TAXONOMY)) {
		const exactMain = topLevelRows.find((row) => row.name.trim() === mainName);
		if (exactMain) {
			mainByName.set(mainName, exactMain);
			canonicalIds.add(exactMain.id);

			const subMap = new Map<string, CategoryRow>();
			subByParentAndName.set(mainName, subMap);

			const childRows = allRows.filter((row) => row.parentId === exactMain.id);
			for (const subName of NEW_CATEGORY_TAXONOMY[mainName]) {
				const exactSub = childRows.find((row) => row.name.trim() === subName);
				if (exactSub) {
					subMap.set(subName, exactSub);
					canonicalIds.add(exactSub.id);
				} else {
					missingSubs.push({ mainName, subName });
					const normalizedSub = normalizeName(subName);
					for (const candidate of allRows) {
						if (normalizeName(candidate.name) === normalizedSub) {
							nearMatches.push({
								expectedName: subName,
								expectedParentName: mainName,
								existingId: candidate.id,
								existingName: candidate.name,
								existingParentId: candidate.parentId,
							});
						}
					}
				}
			}
		} else {
			missingMain.push(mainName);
			const normalizedMain = normalizeName(mainName);
			for (const candidate of allRows) {
				if (normalizeName(candidate.name) === normalizedMain) {
					nearMatches.push({
						expectedName: mainName,
						expectedParentName: null,
						existingId: candidate.id,
						existingName: candidate.name,
						existingParentId: candidate.parentId,
					});
				}
			}
			for (const subName of NEW_CATEGORY_TAXONOMY[mainName]) {
				missingSubs.push({ mainName, subName });
			}
		}
	}

	return {
		mainByName,
		subByParentAndName,
		canonicalIds,
		missingMain,
		missingSubs,
		nearMatches,
	};
}

function warnIfNpmAteApplyFlag(command: string, apply: boolean): void {
	if (!apply && process.env.npm_config_apply === "true") {
		console.warn(
			`Warning: npm intercepted "--apply" instead of passing it to the script. Use "--" before flags: npm run db:categories -- ${command} --apply\n`,
		);
	}
}

async function runSeed(
	db: ReturnType<typeof drizzle<typeof appSchema>>,
	args: string[],
): Promise<void> {
	assertKnownFlags(args, new Set(["--apply"]));
	const apply = args.includes("--apply");
	warnIfNpmAteApplyFlag("seed", apply);

	const allRows = await db.select().from(appSchema.categories);
	const resolved = resolveCanonicalCategories(allRows);

	const totalMain = Object.keys(NEW_CATEGORY_TAXONOMY).length;
	const totalSubs = Object.values(NEW_CATEGORY_TAXONOMY).reduce(
		(sum, subs) => sum + subs.length,
		0,
	);
	const existingMainCount = resolved.mainByName.size;
	const existingSubCount = totalSubs - resolved.missingSubs.length;

	console.log(
		`Mode: ${apply ? "APPLY" : "DRY-RUN"} | Canonical taxonomy: ${totalMain} main categories, ${totalSubs} subcategories`,
	);
	console.log(
		`Already present: ${existingMainCount}/${totalMain} main, ${existingSubCount}/${totalSubs} subcategories`,
	);

	if (resolved.nearMatches.length > 0) {
		console.warn("\nWarning: found near-match category name(s) in DB:");
		for (const match of resolved.nearMatches) {
			console.warn(
				`  - Expected "${match.expectedName}" (${match.expectedParentName ? `under "${match.expectedParentName}"` : "main"}), found existing "${match.existingName}" (id=${match.existingId}, parentId=${match.existingParentId ?? "null"})`,
			);
		}
	}

	if (resolved.missingMain.length === 0 && resolved.missingSubs.length === 0) {
		console.log("\nAll canonical categories already exist. Nothing to create.");
		return;
	}

	if (resolved.missingMain.length > 0) {
		console.log(`\nMissing main categories (${resolved.missingMain.length}):`);
		for (const name of resolved.missingMain) {
			console.log(`  + [Main] ${name}`);
		}
	}

	if (resolved.missingSubs.length > 0) {
		console.log(`\nMissing subcategories (${resolved.missingSubs.length}):`);
		for (const item of resolved.missingSubs) {
			console.log(`  + [Sub]  ${item.mainName} > ${item.subName}`);
		}
	}

	if (!apply) {
		console.log("\nDry-run complete. Re-run with --apply to insert missing categories.");
		return;
	}

	let createdMainCount = 0;
	let createdSubCount = 0;

	await db.transaction(async (tx) => {
		const mainIdByName = new Map<string, string>();
		for (const [name, row] of resolved.mainByName.entries()) {
			mainIdByName.set(name, row.id);
		}

		for (const mainName of resolved.missingMain) {
			const [inserted] = await tx
				.insert(appSchema.categories)
				.values({
					name: mainName,
					parentId: null,
				})
				.returning();
			mainIdByName.set(mainName, inserted.id);
			createdMainCount++;
		}

		for (const { mainName, subName } of resolved.missingSubs) {
			const parentId = mainIdByName.get(mainName);
			if (!parentId) {
				throw new Error(`Parent ID missing for main category "${mainName}"`);
			}
			await tx.insert(appSchema.categories).values({
				name: subName,
				parentId,
			});
			createdSubCount++;
		}
	});

	console.log(
		`\nSeed complete: created ${createdMainCount} main categories and ${createdSubCount} subcategories (existing: ${existingMainCount} main, ${existingSubCount} subcategories).`,
	);
}

async function runExport(
	db: ReturnType<typeof drizzle<typeof appSchema>>,
	targetDatabase: string,
	args: string[],
): Promise<void> {
	assertKnownFlags(args, new Set(["--out"]));
	const customOut = parseFlagValue(args, "--out");
	const outPath = customOut ? resolve(process.cwd(), customOut) : defaultMapPath;

	const [allCategories, allProducts, allLinks] = await Promise.all([
		db.select().from(appSchema.categories),
		db
			.select({
				id: appSchema.products.id,
				barcode: appSchema.products.barcode,
				name: appSchema.products.name,
				brand: appSchema.products.brand,
				status: appSchema.products.status,
				rawIngredientsText: appSchema.products.rawIngredientsText,
			})
			.from(appSchema.products)
			.orderBy(asc(appSchema.products.name), asc(appSchema.products.id)),
		db.select().from(appSchema.productCategories),
	]);

	const categoryById = new Map(allCategories.map((c) => [c.id, c]));
	const resolved = resolveCanonicalCategories(allCategories);

	const mainIdToCanonicalName = new Map<string, string>();
	for (const [mainName, row] of resolved.mainByName.entries()) {
		mainIdToCanonicalName.set(row.id, mainName);
	}

	const subIdToCanonicalPair = new Map<
		string,
		{ mainName: string; subName: string }
	>();
	for (const [mainName, subMap] of resolved.subByParentAndName.entries()) {
		for (const [subName, row] of subMap.entries()) {
			subIdToCanonicalPair.set(row.id, { mainName, subName });
		}
	}

	const categoryIdsByProduct = new Map<string, string[]>();
	for (const link of allLinks) {
		const list = categoryIdsByProduct.get(link.productId) ?? [];
		list.push(link.categoryId);
		categoryIdsByProduct.set(link.productId, list);
	}

	const exportedProducts: ProductExportEntry[] = allProducts.map((product) => {
		const linkedIds = categoryIdsByProduct.get(product.id) ?? [];
		const currentCategories: string[] = [];

		let targetMainCategory = "";
		const targetSubcategories: string[] = [];

		for (const catId of linkedIds) {
			const cat = categoryById.get(catId);
			if (!cat) continue;

			if (cat.parentId) {
				const parent = categoryById.get(cat.parentId);
				currentCategories.push(parent ? `${parent.name} > ${cat.name}` : cat.name);
			} else {
				currentCategories.push(cat.name);
			}

			const canonicalMain = mainIdToCanonicalName.get(catId);
			if (canonicalMain && !targetMainCategory) {
				targetMainCategory = canonicalMain;
			}

			const canonicalSub = subIdToCanonicalPair.get(catId);
			if (canonicalSub) {
				if (!targetMainCategory) {
					targetMainCategory = canonicalSub.mainName;
				}
				if (
					canonicalSub.mainName === targetMainCategory &&
					!targetSubcategories.includes(canonicalSub.subName)
				) {
					targetSubcategories.push(canonicalSub.subName);
				}
			}
		}

		currentCategories.sort((a, b) => a.localeCompare(b));

		return {
			productId: product.id,
			barcode: product.barcode,
			name: product.name,
			brand: product.brand,
			status: product.status,
			rawIngredientsSnippet: truncateText(product.rawIngredientsText, 200),
			currentCategories,
			targetMainCategory,
			targetSubcategories,
		};
	});

	const payload: MigrationMapFile = {
		generatedAt: new Date().toISOString(),
		targetDatabase,
		totalProducts: exportedProducts.length,
		referenceTaxonomy: NEW_CATEGORY_TAXONOMY,
		products: exportedProducts,
	};

	await mkdir(dirname(outPath), { recursive: true });
	await writeFile(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

	console.log(`Exported ${exportedProducts.length} products to ${outPath}`);
}

async function runApplyProducts(
	db: ReturnType<typeof drizzle<typeof appSchema>>,
	args: string[],
): Promise<void> {
	assertKnownFlags(args, new Set(["--file", "--apply", "--allow-partial"]));
	const apply = args.includes("--apply");
	warnIfNpmAteApplyFlag("apply-products", apply);
	const allowPartial = args.includes("--allow-partial");
	const customFile = parseFlagValue(args, "--file");
	const filePath = customFile
		? resolve(process.cwd(), customFile)
		: defaultMapPath;

	if (!existsSync(filePath)) {
		throw new Error(
			`Mapping file not found at ${filePath}. Run "export" first or pass --file <path>.`,
		);
	}

	const rawJson = await readFile(filePath, "utf8");
	const parsed = JSON.parse(rawJson) as Partial<MigrationMapFile>;
	if (!parsed || !Array.isArray(parsed.products)) {
		throw new Error("Invalid mapping JSON: missing top-level 'products' array.");
	}

	const [allCategories, dbProducts] = await Promise.all([
		db.select().from(appSchema.categories),
		db
			.select({
				id: appSchema.products.id,
				name: appSchema.products.name,
			})
			.from(appSchema.products),
	]);

	const resolved = resolveCanonicalCategories(allCategories);
	if (resolved.missingMain.length > 0 || resolved.missingSubs.length > 0) {
		throw new Error(
			`Canonical taxonomy is incomplete in DB (${resolved.missingMain.length} missing main, ${resolved.missingSubs.length} missing subcategories). Run "seed --apply" first.`,
		);
	}

	const dbProductIds = new Set(dbProducts.map((p) => p.id));
	const seenProductIds = new Set<string>();
	const validationErrors: string[] = [];
	const zeroSubWarnings: string[] = [];

	const plannedAssignments: Array<{
		productId: string;
		name: string;
		mainName: string;
		subNames: string[];
		categoryIds: string[];
	}> = [];

	for (let i = 0; i < parsed.products.length; i++) {
		const entry = parsed.products[i];
		const label = `entry[${i}] (${entry?.name || entry?.productId || "unknown"})`;

		if (!entry || typeof entry.productId !== "string" || !entry.productId.trim()) {
			validationErrors.push(`${label}: missing valid productId.`);
			continue;
		}

		if (seenProductIds.has(entry.productId)) {
			validationErrors.push(`${label}: duplicate productId "${entry.productId}".`);
			continue;
		}
		seenProductIds.add(entry.productId);

		if (!dbProductIds.has(entry.productId)) {
			validationErrors.push(
				`${label}: productId "${entry.productId}" does not exist in target DB.`,
			);
			continue;
		}

		const mainName =
			typeof entry.targetMainCategory === "string"
				? entry.targetMainCategory.trim()
				: "";

		if (!mainName) {
			validationErrors.push(`${label}: targetMainCategory is empty.`);
			continue;
		}

		const validSubs = NEW_CATEGORY_TAXONOMY[mainName];
		const mainRow = resolved.mainByName.get(mainName);
		if (!validSubs || !mainRow) {
			validationErrors.push(
				`${label}: unknown targetMainCategory "${mainName}".`,
			);
			continue;
		}

		if (!Array.isArray(entry.targetSubcategories)) {
			validationErrors.push(`${label}: targetSubcategories must be an array.`);
			continue;
		}

		const subMap = resolved.subByParentAndName.get(mainName);
		const subIds: string[] = [];
		const uniqueSubNames: string[] = [];
		let entryHasSubError = false;

		for (const rawSub of entry.targetSubcategories) {
			const subName = typeof rawSub === "string" ? rawSub.trim() : "";
			if (!subName) {
				validationErrors.push(`${label}: contains empty subcategory string.`);
				entryHasSubError = true;
				continue;
			}
			const subRow = subMap?.get(subName);
			if (!validSubs.includes(subName) || !subRow) {
				validationErrors.push(
					`${label}: "${subName}" is not a valid subcategory of "${mainName}".`,
				);
				entryHasSubError = true;
				continue;
			}
			if (!subIds.includes(subRow.id)) {
				subIds.push(subRow.id);
				uniqueSubNames.push(subName);
			}
		}

		if (entryHasSubError) continue;

		if (subIds.length === 0) {
			zeroSubWarnings.push(`${entry.name} (${entry.productId}) -> ${mainName}`);
		}

		plannedAssignments.push({
			productId: entry.productId,
			name: entry.name || entry.productId,
			mainName,
			subNames: uniqueSubNames,
			categoryIds: [mainRow.id, ...subIds],
		});
	}

	const missingDbProducts = dbProducts.filter((p) => !seenProductIds.has(p.id));
	if (missingDbProducts.length > 0 && !allowPartial) {
		validationErrors.push(
			`${missingDbProducts.length} product(s) in DB are missing from ${filePath} (pass --allow-partial to override): ${missingDbProducts
				.slice(0, 5)
				.map((p) => `${p.name} (${p.id})`)
				.join(", ")}${missingDbProducts.length > 5 ? ", ..." : ""}`,
		);
	}

	if (validationErrors.length > 0) {
		console.error(
			`\nValidation failed with ${validationErrors.length} error(s):`,
		);
		for (const err of validationErrors.slice(0, 30)) {
			console.error(`  - ${err}`);
		}
		if (validationErrors.length > 30) {
			console.error(`  ...and ${validationErrors.length - 30} more error(s).`);
		}
		process.exitCode = 1;
		return;
	}

	const countsByMain = new Map<string, number>();
	const countsBySub = new Map<string, number>();
	for (const item of plannedAssignments) {
		countsByMain.set(item.mainName, (countsByMain.get(item.mainName) ?? 0) + 1);
		for (const subName of item.subNames) {
			const key = `${item.mainName} > ${subName}`;
			countsBySub.set(key, (countsBySub.get(key) ?? 0) + 1);
		}
	}

	console.log(
		`Mode: ${apply ? "APPLY" : "DRY-RUN"} | Products validated: ${plannedAssignments.length} (DB total: ${dbProducts.length})`,
	);

	if (missingDbProducts.length > 0 && allowPartial) {
		console.warn(
			`Warning: ${missingDbProducts.length} DB product(s) omitted from mapping file (--allow-partial active).`,
		);
	}

	if (zeroSubWarnings.length > 0) {
		console.warn(
			`\nWarning: ${zeroSubWarnings.length} product(s) have 0 subcategories assigned (only Main Category will be linked):`,
		);
		for (const warn of zeroSubWarnings.slice(0, 15)) {
			console.warn(`  - ${warn}`);
		}
		if (zeroSubWarnings.length > 15) {
			console.warn(`  ...and ${zeroSubWarnings.length - 15} more.`);
		}
	}

	console.log("\nPlanned distribution by Main Category:");
	for (const mainName of Object.keys(NEW_CATEGORY_TAXONOMY)) {
		console.log(`  - ${mainName}: ${countsByMain.get(mainName) ?? 0}`);
	}

	console.log("\nPlanned distribution by Subcategory:");
	for (const [mainName, subs] of Object.entries(NEW_CATEGORY_TAXONOMY)) {
		for (const subName of subs) {
			const key = `${mainName} > ${subName}`;
			console.log(`  - ${key}: ${countsBySub.get(key) ?? 0}`);
		}
	}

	if (!apply) {
		console.log(
			"\nDry-run complete. Re-run with --apply to update product_categories.",
		);
		return;
	}

	await db.transaction(async (tx) => {
		for (const item of plannedAssignments) {
			await tx
				.delete(appSchema.productCategories)
				.where(eq(appSchema.productCategories.productId, item.productId));

			await tx.insert(appSchema.productCategories).values(
				item.categoryIds.map((categoryId) => ({
					productId: item.productId,
					categoryId,
				})),
			);
		}
	});

	console.log(
		`\nApplied new category assignments to ${plannedAssignments.length} product(s).`,
	);
}

async function runCleanup(
	db: ReturnType<typeof drizzle<typeof appSchema>>,
	args: string[],
): Promise<void> {
	assertKnownFlags(args, new Set(["--apply", "--keep-uncategorized"]));
	const apply = args.includes("--apply");
	warnIfNpmAteApplyFlag("cleanup", apply);
	const keepUncategorized = args.includes("--keep-uncategorized");

	const allCategories = await db.select().from(appSchema.categories);
	const resolved = resolveCanonicalCategories(allCategories);

	const preservedIds = new Set(resolved.canonicalIds);
	if (keepUncategorized) {
		for (const cat of allCategories) {
			if (cat.name.trim() === "Uncategorized") {
				preservedIds.add(cat.id);
			}
		}
	}

	const oldCategories = allCategories.filter((cat) => !preservedIds.has(cat.id));

	if (oldCategories.length === 0) {
		console.log("No old categories found. Nothing to clean up.");
		return;
	}

	const oldCategoryIds = oldCategories.map((c) => c.id);
	const oldIdSet = new Set(oldCategoryIds);

	const canonicalWithOldParent = allCategories.filter(
		(cat) =>
			resolved.canonicalIds.has(cat.id) &&
			cat.parentId !== null &&
			oldIdSet.has(cat.parentId),
	);
	if (canonicalWithOldParent.length > 0) {
		throw new Error(
			`Safety check failed: canonical category "${canonicalWithOldParent[0].name}" has parentId pointing to an old category.`,
		);
	}

	const blockingLinks = await db
		.select({
			categoryId: appSchema.productCategories.categoryId,
			productId: appSchema.products.id,
			productName: appSchema.products.name,
		})
		.from(appSchema.productCategories)
		.innerJoin(
			appSchema.products,
			eq(appSchema.productCategories.productId, appSchema.products.id),
		)
		.where(inArray(appSchema.productCategories.categoryId, oldCategoryIds))
		.orderBy(asc(appSchema.products.name));

	if (blockingLinks.length > 0) {
		const categoryById = new Map(oldCategories.map((c) => [c.id, c]));
		const productsByCategory = new Map<string, Set<string>>();
		for (const link of blockingLinks) {
			const set = productsByCategory.get(link.categoryId) ?? new Set<string>();
			set.add(link.productName);
			productsByCategory.set(link.categoryId, set);
		}

		console.error(
			`\nCannot clean up: ${productsByCategory.size} old category(ies) still have associated products:`,
		);
		for (const [catId, prodNames] of productsByCategory.entries()) {
			const cat = categoryById.get(catId);
			const samples = Array.from(prodNames).slice(0, 5).join(", ");
			console.error(
				`  - "${cat?.name ?? catId}" (${prodNames.size} product(s)): ${samples}${prodNames.size > 5 ? ", ..." : ""}`,
			);
		}
		console.error(
			"\nReassign those products first via apply-products before running cleanup.",
		);
		process.exitCode = 1;
		return;
	}

	const oldSubcategories = oldCategories
		.filter((c) => c.parentId !== null)
		.sort((a, b) => a.name.localeCompare(b.name));
	const oldMainCategories = oldCategories
		.filter((c) => c.parentId === null)
		.sort((a, b) => a.name.localeCompare(b.name));

	console.log(
		`Mode: ${apply ? "APPLY" : "DRY-RUN"} | Old categories to delete: ${oldSubcategories.length} subcategories, ${oldMainCategories.length} main categories`,
	);

	if (oldSubcategories.length > 0) {
		console.log("\nOld subcategories:");
		for (const cat of oldSubcategories) {
			console.log(`  - [Sub]  ${cat.name} (${cat.id})`);
		}
	}

	if (oldMainCategories.length > 0) {
		console.log("\nOld main categories:");
		for (const cat of oldMainCategories) {
			console.log(`  - [Main] ${cat.name} (${cat.id})`);
		}
	}

	if (!apply) {
		console.log("\nDry-run complete. Re-run with --apply to delete old categories.");
		return;
	}

	await db.transaction(async (tx) => {
		if (oldSubcategories.length > 0) {
			await tx.delete(appSchema.categories).where(
				inArray(
					appSchema.categories.id,
					oldSubcategories.map((c) => c.id),
				),
			);
		}
		if (oldMainCategories.length > 0) {
			await tx.delete(appSchema.categories).where(
				and(
					inArray(
						appSchema.categories.id,
						oldMainCategories.map((c) => c.id),
					),
					isNull(appSchema.categories.parentId),
				),
			);
		}
	});

	console.log(
		`\nCleanup complete: deleted ${oldSubcategories.length} old subcategories and ${oldMainCategories.length} old main categories.`,
	);
}

async function main(): Promise<void> {
	const argv = process.argv.slice(2);
	const command = argv[0];

	if (!command || command === "--help" || command === "-h") {
		printHelp();
		return;
	}

	const subArgs = argv.slice(1);
	if (subArgs.includes("--help") || subArgs.includes("-h")) {
		printHelp();
		return;
	}

	const validCommands = new Set([
		"seed",
		"export",
		"apply-products",
		"cleanup",
	]);
	if (!validCommands.has(command)) {
		console.error(`Unknown command: ${command}\n`);
		printHelp();
		process.exitCode = 1;
		return;
	}

	const { pool, db, target } = await createDbConnection();

	try {
		switch (command) {
			case "seed":
				await runSeed(db, subArgs);
				break;
			case "export":
				await runExport(db, target, subArgs);
				break;
			case "apply-products":
				await runApplyProducts(db, subArgs);
				break;
			case "cleanup":
				await runCleanup(db, subArgs);
				break;
		}
	} finally {
		await pool.end();
	}
}

main().catch((err: unknown) => {
	console.error(
		"Command failed:",
		err instanceof Error ? err.message : String(err),
	);
	process.exitCode = 1;
});
