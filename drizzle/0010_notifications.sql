CREATE TABLE "notification" (
	"user_id" text NOT NULL,
	"post_id" integer NOT NULL,
	"is_quote" boolean NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notification_user_id_post_id_pk" PRIMARY KEY("user_id","post_id")
);
--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_post_idx" ON "notification" USING btree ("post_id");