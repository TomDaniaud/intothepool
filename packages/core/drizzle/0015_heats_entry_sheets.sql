CREATE TABLE "entry_sheets" (
	"competition_id" text NOT NULL,
	"iuf" text NOT NULL,
	"sheet" jsonb NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "entry_sheets_competition_id_iuf_pk" PRIMARY KEY("competition_id","iuf")
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "heats_read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "heats" ADD COLUMN "time" text;--> statement-breakpoint
ALTER TABLE "heats" ADD COLUMN "lanes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "entry_sheets" ADD CONSTRAINT "entry_sheets_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_sheets_iuf" ON "entry_sheets" USING btree ("iuf");