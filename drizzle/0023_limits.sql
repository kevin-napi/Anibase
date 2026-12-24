-- For the indexes that make the forum's search fast.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "request_log" (
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "topics_seen_id" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "request_log" ADD CONSTRAINT "request_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "request_log_user_idx" ON "request_log" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "post_opening_idx" ON "post" USING btree ("created_at") WHERE "post"."is_opening";--> statement-breakpoint
CREATE INDEX "post_body_idx" ON "post" USING gin ("body" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "topic_title_idx" ON "topic" USING gin ("title" gin_trgm_ops);