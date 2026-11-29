CREATE TABLE "calendar_event_choices" (
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"mine" boolean NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_event_choices_user_id_key_pk" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
ALTER TABLE "calendar_event_choices" ADD CONSTRAINT "calendar_event_choices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;