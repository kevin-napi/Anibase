CREATE TABLE "monthly_portrait" (
	"month" text PRIMARY KEY NOT NULL,
	"anime_id" integer NOT NULL,
	"anime_title" jsonb NOT NULL,
	"name" text NOT NULL,
	"image" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ban" ADD COLUMN "is_mute" boolean DEFAULT false NOT NULL;