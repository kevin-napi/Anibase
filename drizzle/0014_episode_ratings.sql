CREATE TABLE "episode_rating" (
	"topic_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"score" smallint NOT NULL,
	CONSTRAINT "episode_rating_topic_id_user_id_pk" PRIMARY KEY("topic_id","user_id"),
	CONSTRAINT "episode_rating_score_check" CHECK ("episode_rating"."score" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "episode_rating" ADD CONSTRAINT "episode_rating_topic_id_episode_topic_topic_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."episode_topic"("topic_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "episode_rating" ADD CONSTRAINT "episode_rating_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;