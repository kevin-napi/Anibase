ALTER TABLE "profile" ADD COLUMN "favorite_manga" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "favorite_characters" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "favorite_voices" integer[] DEFAULT '{}' NOT NULL;