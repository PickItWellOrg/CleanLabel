CREATE INDEX "categories_parent_id_idx" ON "categories" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "categories_name_trgm_idx" ON "categories" USING gin (public.immutable_unaccent("name") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "product_categories_category_product_idx" ON "product_categories" USING btree ("category_id","product_id");--> statement-breakpoint
CREATE INDEX "product_ingredients_ingredient_product_idx" ON "product_ingredients" USING btree ("ingredient_id","product_id");--> statement-breakpoint
CREATE INDEX "product_store_submissions_status_created_idx" ON "product_store_submissions" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "product_store_submissions_product_id_idx" ON "product_store_submissions" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "product_store_submissions_submitted_by_id_idx" ON "product_store_submissions" USING btree ("submitted_by_id");--> statement-breakpoint
CREATE INDEX "product_stores_store_product_idx" ON "product_stores" USING btree ("store_id","product_id");--> statement-breakpoint
CREATE INDEX "products_approved_created_id_idx" ON "products" USING btree ("created_at","id") WHERE "products"."status" = 'approved';--> statement-breakpoint
CREATE INDEX "products_approved_score_created_id_idx" ON "products" USING btree ("score","created_at","id") WHERE "products"."status" = 'approved';--> statement-breakpoint
CREATE INDEX "products_status_created_idx" ON "products" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "products_submitted_by_id_idx" ON "products" USING btree ("submitted_by_id") WHERE "products"."submitted_by_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "products_search_trgm_idx" ON "products" USING gin (public.immutable_unaccent("name" || ' ' || "brand" || ' ' || coalesce("raw_ingredients_text", '')) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "user_role_created_at_idx" ON "user" USING btree ("role","created_at");