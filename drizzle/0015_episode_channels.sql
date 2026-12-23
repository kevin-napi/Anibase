CREATE TABLE "announced_episode" (
	"guild_id" text NOT NULL,
	"media_id" integer NOT NULL,
	"episode" integer NOT NULL,
	"announced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announced_episode_guild_id_media_id_episode_pk" PRIMARY KEY("guild_id","media_id","episode")
);
--> statement-breakpoint
CREATE TABLE "episode_channel" (
	"guild_id" text PRIMARY KEY NOT NULL,
	"channel_id" text NOT NULL,
	"role_id" text NOT NULL,
	"since" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "announced_episode" ADD CONSTRAINT "announced_episode_guild_id_episode_channel_guild_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."episode_channel"("guild_id") ON DELETE cascade ON UPDATE no action;