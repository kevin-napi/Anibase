CREATE TABLE "bot_log" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bot_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"interaction_id" text NOT NULL,
	"guild_id" text NOT NULL,
	"channel_id" text,
	"command" text NOT NULL,
	"result" text NOT NULL,
	"actor_discord_id" text NOT NULL,
	"actor_user_id" text,
	"receiver_discord_id" text,
	"receiver_user_id" text,
	"amount" smallint,
	"gift_id" integer,
	"character_id" integer,
	"character" text,
	"rarity" "rarity",
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_log_interaction_id_unique" UNIQUE("interaction_id")
);
--> statement-breakpoint
CREATE TABLE "gift" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "gift_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"amount" smallint NOT NULL,
	"opened" smallint DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_amount_check" CHECK ("gift"."amount" between 1 and 10),
	CONSTRAINT "gift_opened_check" CHECK ("gift"."opened" between 0 and "gift"."amount")
);
--> statement-breakpoint
ALTER TABLE "loot_box" ALTER COLUMN "opened_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "loot_character" ADD COLUMN "gift_id" integer;--> statement-breakpoint
ALTER TABLE "loot_character" ADD COLUMN "gift_box" smallint;--> statement-breakpoint
ALTER TABLE "loot_character" ADD COLUMN "is_picked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bot_log" ADD CONSTRAINT "bot_log_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bot_log" ADD CONSTRAINT "bot_log_receiver_user_id_user_id_fk" FOREIGN KEY ("receiver_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift" ADD CONSTRAINT "gift_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bot_log_created_idx" ON "bot_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "bot_log_actor_idx" ON "bot_log" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "bot_log_receiver_idx" ON "bot_log" USING btree ("receiver_user_id");--> statement-breakpoint
CREATE INDEX "gift_user_idx" ON "gift" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "loot_character" ADD CONSTRAINT "loot_character_gift_id_gift_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."gift"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "loot_character_gift_idx" ON "loot_character" USING btree ("gift_id");