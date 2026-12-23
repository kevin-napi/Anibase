CREATE TABLE "episode_topic" (
	"topic_id" integer PRIMARY KEY NOT NULL,
	"media_id" integer NOT NULL,
	"episode" integer NOT NULL,
	"cover" text,
	"color" text
);
--> statement-breakpoint
ALTER TABLE "episode_topic" ADD CONSTRAINT "episode_topic_topic_id_topic_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topic"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "episode_topic_episode_idx" ON "episode_topic" USING btree ("media_id","episode");