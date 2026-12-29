CREATE TABLE "character_picture" (
	"id" text PRIMARY KEY NOT NULL,
	"character_id" integer NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "upload_log" ADD COLUMN "is_gallery" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "character_picture" ADD CONSTRAINT "character_picture_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "character_picture_character_idx" ON "character_picture" USING btree ("character_id","created_at");--> statement-breakpoint
CREATE INDEX "character_picture_added_by_idx" ON "character_picture" USING btree ("added_by");