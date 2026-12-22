CREATE TYPE "public"."list_status" AS ENUM('watching', 'completed', 'planning', 'paused', 'dropped');--> statement-breakpoint
CREATE TABLE "list_entry" (
	"user_id" text NOT NULL,
	"anime_id" integer NOT NULL,
	"status" "list_status" NOT NULL,
	"score" smallint,
	"progress" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "list_entry_user_id_anime_id_pk" PRIMARY KEY("user_id","anime_id"),
	CONSTRAINT "list_entry_score_check" CHECK ("list_entry"."score" between 1 and 10),
	CONSTRAINT "list_entry_progress_check" CHECK ("list_entry"."progress" >= 0)
);
--> statement-breakpoint
ALTER TABLE "list_entry" ADD CONSTRAINT "list_entry_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "list_entry_user_status_idx" ON "list_entry" USING btree ("user_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "list_entry_anime_id_idx" ON "list_entry" USING btree ("anime_id");