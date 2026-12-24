CREATE TABLE "kept_image" (
	"id" text NOT NULL,
	"kept_post_id" integer NOT NULL,
	"position" smallint NOT NULL,
	"type" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"size" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "kept_image_kept_post_id_id_pk" PRIMARY KEY("kept_post_id","id")
);
--> statement-breakpoint
CREATE TABLE "kept_post" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "kept_post_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text,
	"name" text,
	"logins" text[] DEFAULT '{}' NOT NULL,
	"is_edit" boolean NOT NULL,
	"topic_title" text,
	"is_opening" boolean DEFAULT false NOT NULL,
	"poll" text[] DEFAULT '{}' NOT NULL,
	"pictures" smallint DEFAULT 0 NOT NULL,
	"kind" "media_kind",
	"media_id" integer,
	"body" text NOT NULL,
	"reasons" text[] NOT NULL,
	"reported_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "past_login" (
	"user_id" text NOT NULL,
	"login" text NOT NULL,
	CONSTRAINT "past_login_user_id_login_pk" PRIMARY KEY("user_id","login")
);
--> statement-breakpoint
CREATE TABLE "report_log" (
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kept_image" ADD CONSTRAINT "kept_image_kept_post_id_kept_post_id_fk" FOREIGN KEY ("kept_post_id") REFERENCES "public"."kept_post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kept_post" ADD CONSTRAINT "kept_post_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_login" ADD CONSTRAINT "past_login_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_log" ADD CONSTRAINT "report_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kept_image_id_idx" ON "kept_image" USING btree ("id");--> statement-breakpoint
CREATE INDEX "kept_post_user_idx" ON "kept_post" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "report_log_user_idx" ON "report_log" USING btree ("user_id","created_at");