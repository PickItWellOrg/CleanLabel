CREATE TYPE "public"."product_error_report_status" AS ENUM('open', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TABLE "product_error_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"details" text NOT NULL,
	"submitted_by_id" text,
	"status" "product_error_report_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	"reviewed_by_id" text
);
--> statement-breakpoint
ALTER TABLE "product_error_reports" ADD CONSTRAINT "product_error_reports_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_error_reports" ADD CONSTRAINT "product_error_reports_submitted_by_id_user_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_error_reports" ADD CONSTRAINT "product_error_reports_reviewed_by_id_user_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_error_reports_open_user_product_uidx" ON "product_error_reports" USING btree ("product_id","submitted_by_id") WHERE "product_error_reports"."status" = 'open' AND "product_error_reports"."submitted_by_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "product_error_reports_product_status_idx" ON "product_error_reports" USING btree ("product_id","status");--> statement-breakpoint
CREATE INDEX "product_error_reports_status_created_idx" ON "product_error_reports" USING btree ("status","created_at");