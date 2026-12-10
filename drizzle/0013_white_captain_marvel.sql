ALTER TABLE "products" DROP CONSTRAINT "products_submitted_by_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_submitted_by_id_user_id_fk" FOREIGN KEY ("submitted_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;