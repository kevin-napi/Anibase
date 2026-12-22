CREATE TYPE "public"."rarity" AS ENUM('standing_room', 'balcony', 'front_row', 'backstage', 'headliner');--> statement-breakpoint
CREATE TABLE "loot_box" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loot_box_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "loot_character" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"slot" smallint NOT NULL,
	"character_id" integer NOT NULL,
	"rarity" "rarity" NOT NULL,
	CONSTRAINT "loot_character_user_id_day_slot_pk" PRIMARY KEY("user_id","day","slot")
);
--> statement-breakpoint
ALTER TABLE "loot_box" ADD CONSTRAINT "loot_box_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loot_character" ADD CONSTRAINT "loot_character_user_id_day_loot_box_user_id_day_fk" FOREIGN KEY ("user_id","day") REFERENCES "public"."loot_box"("user_id","day") ON DELETE cascade ON UPDATE no action;