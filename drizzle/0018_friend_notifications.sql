ALTER TABLE "friendship" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD COLUMN "friends" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- Older friendships are no news.
UPDATE "friendship" SET "read_at" = now() WHERE "accepted_at" IS NOT NULL;
