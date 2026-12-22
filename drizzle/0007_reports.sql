CREATE TYPE "public"."report_reason" AS ENUM('spoilers', 'abuse', 'spam', 'other');--> statement-breakpoint
CREATE TABLE "moderator" (
	"user_id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_report" (
	"reporter_id" text NOT NULL,
	"user_id" text NOT NULL,
	"media_id" integer NOT NULL,
	"reason" "report_reason" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "review_report_user_id_media_id_reporter_id_pk" PRIMARY KEY("user_id","media_id","reporter_id")
);
--> statement-breakpoint
ALTER TABLE "review" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "moderator" ADD CONSTRAINT "moderator_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_report" ADD CONSTRAINT "review_report_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_report" ADD CONSTRAINT "review_report_user_id_media_id_review_user_id_media_id_fk" FOREIGN KEY ("user_id","media_id") REFERENCES "public"."review"("user_id","media_id") ON DELETE cascade ON UPDATE no action;