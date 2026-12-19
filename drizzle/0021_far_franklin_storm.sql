CREATE TABLE "store_proof_uploads" (
	"key" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"claimed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "store_proof_uploads" ADD CONSTRAINT "store_proof_uploads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_proof_uploads_user_created_idx" ON "store_proof_uploads" USING btree ("user_id","created_at");