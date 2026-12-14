DROP TABLE "off_category_mappings" CASCADE;--> statement-breakpoint
DROP TABLE "off_ingredient_mappings" CASCADE;--> statement-breakpoint
DROP TABLE "unmapped_off_ingredients" CASCADE;--> statement-breakpoint
DROP TABLE "unmapped_off_tags" CASCADE;--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "off_tags";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "is_reviewed";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "off_ingredients";