CREATE TABLE "follows" (
	"user_id" text NOT NULL,
	"swimmer_iuf" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "follows_user_id_swimmer_iuf_pk" PRIMARY KEY("user_id","swimmer_iuf")
);
--> statement-breakpoint
ALTER TABLE "follows" ADD CONSTRAINT "follows_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "follows_swimmer" ON "follows" USING btree ("swimmer_iuf");