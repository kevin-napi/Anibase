CREATE TABLE "kept_message" (
	"message_id" integer PRIMARY KEY NOT NULL,
	"user_id" text,
	"name" text,
	"logins" text[] DEFAULT '{}' NOT NULL,
	"body" text NOT NULL,
	"reason" "report_reason" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"reported_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "send_key" text;--> statement-breakpoint
ALTER TABLE "kept_message" ADD CONSTRAINT "kept_message_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kept_message_user_idx" ON "kept_message" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "message_send_key_idx" ON "message" USING btree ("user_id","send_key");