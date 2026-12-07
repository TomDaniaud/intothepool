CREATE TABLE "archive_pages" (
	"competition_id" text NOT NULL,
	"ffn_event_id" text NOT NULL,
	"results" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "archive_pages_competition_id_ffn_event_id_pk" PRIMARY KEY("competition_id","ffn_event_id")
);
--> statement-breakpoint
ALTER TABLE "archive_pages" ADD CONSTRAINT "archive_pages_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;