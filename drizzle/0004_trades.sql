ALTER TABLE "loot_character" ADD COLUMN "trade" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loot_character" ADD COLUMN "traded_at" timestamp with time zone;