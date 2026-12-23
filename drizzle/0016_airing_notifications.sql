CREATE TYPE "public"."airing_news" AS ENUM('episode', 'upcoming');--> statement-breakpoint
CREATE TABLE "airing_notification" (
	"user_id" text NOT NULL,
	"media_id" integer NOT NULL,
	"episode" integer NOT NULL,
	"news" "airing_news" NOT NULL,
	"title" text NOT NULL,
	"airs_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "airing_notification_user_id_media_id_episode_news_pk" PRIMARY KEY("user_id","media_id","episode","news")
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"episodes" boolean DEFAULT true NOT NULL,
	"upcoming" boolean DEFAULT true NOT NULL,
	"replies" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "airing_notification" ADD CONSTRAINT "airing_notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "airing_notification_created_idx" ON "airing_notification" USING btree ("created_at");