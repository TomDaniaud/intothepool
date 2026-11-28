ALTER TYPE "public"."structure_kind" ADD VALUE 'foreign' BEFORE 'other';--> statement-breakpoint
CREATE TABLE "relay_legs" (
	"relay_team_id" uuid NOT NULL,
	"leg_order" smallint NOT NULL,
	"swimmer_iuf" text,
	"swimmer_name" text NOT NULL,
	"leg_time_cs" integer,
	CONSTRAINT "relay_legs_relay_team_id_leg_order_pk" PRIMARY KEY("relay_team_id","leg_order")
);
--> statement-breakpoint
CREATE TABLE "relay_teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"structure_id" text,
	"name" text NOT NULL,
	"heat_id" uuid,
	"lane" smallint,
	"entry_time_cs" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "events_competition";--> statement-breakpoint
DROP INDEX "events_competition_ffn_event";--> statement-breakpoint
ALTER TABLE "results" ALTER COLUMN "swimmer_iuf" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "heats_ref" jsonb;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "relay_team_id" uuid;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "status_detail" text;--> statement-breakpoint
ALTER TABLE "results" ADD COLUMN "hors_concours" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "structures" ADD COLUMN "ffn_code" text;--> statement-breakpoint
ALTER TABLE "structures" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "relay_legs" ADD CONSTRAINT "relay_legs_relay_team_id_relay_teams_id_fk" FOREIGN KEY ("relay_team_id") REFERENCES "public"."relay_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relay_legs" ADD CONSTRAINT "relay_legs_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relay_teams" ADD CONSTRAINT "relay_teams_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relay_teams" ADD CONSTRAINT "relay_teams_structure_id_structures_id_fk" FOREIGN KEY ("structure_id") REFERENCES "public"."structures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relay_teams" ADD CONSTRAINT "relay_teams_heat_id_heats_id_fk" FOREIGN KEY ("heat_id") REFERENCES "public"."heats"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "relay_legs_swimmer" ON "relay_legs" USING btree ("swimmer_iuf");--> statement-breakpoint
CREATE INDEX "relay_teams_event" ON "relay_teams" USING btree ("event_id");--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_relay_team_id_relay_teams_id_fk" FOREIGN KEY ("relay_team_id") REFERENCES "public"."relay_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "events_competition_label" ON "events" USING btree ("competition_id","label");--> statement-breakpoint
CREATE UNIQUE INDEX "results_event_relay_team" ON "results" USING btree ("event_id","relay_team_id");--> statement-breakpoint
CREATE INDEX "events_competition_ffn_event" ON "events" USING btree ("competition_id","ffn_event_id");--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_one_owner" CHECK (("results"."swimmer_iuf" is null) <> ("results"."relay_team_id" is null));