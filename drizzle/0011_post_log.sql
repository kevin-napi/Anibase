CREATE TABLE "post_log" (
	"user_id" text NOT NULL,
	"is_topic" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "post_log" ADD CONSTRAINT "post_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_log_user_idx" ON "post_log" USING btree ("user_id","created_at");