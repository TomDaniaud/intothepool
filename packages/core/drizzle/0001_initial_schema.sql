CREATE TYPE "public"."competition_level" AS ENUM('INTERNATIONAL', 'NATIONAL', 'REGIONAL', 'DEPARTEMENTAL');--> statement-breakpoint
CREATE TYPE "public"."competition_status" AS ENUM('active', 'frozen', 'removed');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('F', 'M', 'X');--> statement-breakpoint
CREATE TYPE "public"."result_status" AS ENUM('OK', 'DSQ', 'DNS', 'DNF');--> statement-breakpoint
CREATE TYPE "public"."stroke" AS ENUM('NL', 'DOS', 'BRASSE', 'PAP', '4N');--> statement-breakpoint
CREATE TYPE "public"."structure_kind" AS ENUM('club', 'region', 'other');--> statement-breakpoint
CREATE TABLE "competition_swimmers" (
	"competition_id" text NOT NULL,
	"swimmer_iuf" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "competition_swimmers_competition_id_swimmer_iuf_pk" PRIMARY KEY("competition_id","swimmer_iuf")
);
--> statement-breakpoint
CREATE TABLE "competitions" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"location" text,
	"level" "competition_level" NOT NULL,
	"pool_size" smallint,
	"start_date" date NOT NULL,
	"end_date" date,
	"image_url" text,
	"status" "competition_status" DEFAULT 'active' NOT NULL,
	"last_synced_at" timestamp with time zone,
	"frozen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"swimmer_iuf" text NOT NULL,
	"heat_id" uuid,
	"lane" smallint,
	"entry_time_cs" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competition_id" text NOT NULL,
	"ffn_event_id" text,
	"label" text NOT NULL,
	"distance" smallint NOT NULL,
	"stroke" "stroke" NOT NULL,
	"gender" "gender" NOT NULL,
	"is_relay" boolean DEFAULT false NOT NULL,
	"round" text,
	"starts_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "heats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"number" smallint NOT NULL,
	"starts_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"swimmer_iuf" text NOT NULL,
	"status" "result_status" DEFAULT 'OK' NOT NULL,
	"rank" smallint,
	"time_cs" integer,
	"points" smallint,
	"reaction_cs" smallint,
	"qualification" text,
	"remark" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "splits" (
	"result_id" uuid NOT NULL,
	"distance" smallint NOT NULL,
	"cumulative_cs" integer NOT NULL,
	CONSTRAINT "splits_result_id_distance_pk" PRIMARY KEY("result_id","distance")
);
--> statement-breakpoint
CREATE TABLE "structures" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" "structure_kind" DEFAULT 'club' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "swimmers" (
	"iuf" text PRIMARY KEY NOT NULL,
	"last_name" text NOT NULL,
	"first_name" text NOT NULL,
	"birth_year" smallint,
	"gender" "gender",
	"structure_id" text,
	"search_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competition_swimmers" ADD CONSTRAINT "competition_swimmers_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_swimmers" ADD CONSTRAINT "competition_swimmers_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_heat_id_heats_id_fk" FOREIGN KEY ("heat_id") REFERENCES "public"."heats"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heats" ADD CONSTRAINT "heats_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "results" ADD CONSTRAINT "results_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "splits" ADD CONSTRAINT "splits_result_id_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "public"."results"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swimmers" ADD CONSTRAINT "swimmers_structure_id_structures_id_fk" FOREIGN KEY ("structure_id") REFERENCES "public"."structures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_swimmers_swimmer" ON "competition_swimmers" USING btree ("swimmer_iuf");--> statement-breakpoint
CREATE INDEX "competitions_status_start" ON "competitions" USING btree ("status","start_date");--> statement-breakpoint
CREATE UNIQUE INDEX "entries_event_swimmer" ON "entries" USING btree ("event_id","swimmer_iuf");--> statement-breakpoint
CREATE INDEX "entries_swimmer" ON "entries" USING btree ("swimmer_iuf");--> statement-breakpoint
CREATE UNIQUE INDEX "events_competition_ffn_event" ON "events" USING btree ("competition_id","ffn_event_id");--> statement-breakpoint
CREATE INDEX "events_competition" ON "events" USING btree ("competition_id");--> statement-breakpoint
CREATE UNIQUE INDEX "heats_event_number" ON "heats" USING btree ("event_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "results_event_swimmer" ON "results" USING btree ("event_id","swimmer_iuf");--> statement-breakpoint
CREATE INDEX "results_swimmer" ON "results" USING btree ("swimmer_iuf");--> statement-breakpoint
CREATE INDEX "swimmers_search_name_trgm" ON "swimmers" USING gin ("search_name" gin_trgm_ops);