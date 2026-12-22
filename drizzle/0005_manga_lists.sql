CREATE TYPE "public"."media_kind" AS ENUM('anime', 'manga');--> statement-breakpoint
ALTER TABLE "list_entry" ADD COLUMN "kind" "media_kind" DEFAULT 'anime' NOT NULL;