CREATE TYPE "public"."level_code" AS ENUM('INT', 'NAT', 'ZON', 'REG', 'DEP', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."pool_size" AS ENUM('25', '50');--> statement-breakpoint
CREATE TABLE "performances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"swimmer_iuf" text NOT NULL,
	"distance" smallint NOT NULL,
	"stroke" "stroke" NOT NULL,
	"pool_size" "pool_size" NOT NULL,
	"time_cs" integer NOT NULL,
	"performed_on" date NOT NULL,
	"age" smallint,
	"points" smallint,
	"city" text,
	"country" text,
	"level" "level_code" NOT NULL,
	"extranat_competition_id" text,
	"extranat_event_id" text,
	"club_name" text
);
--> statement-breakpoint
CREATE TABLE "swimmer_history_sync" (
	"swimmer_iuf" text PRIMARY KEY NOT NULL,
	"synced_at" timestamp with time zone NOT NULL,
	"performance_count" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "performances" ADD CONSTRAINT "performances_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "swimmer_history_sync" ADD CONSTRAINT "swimmer_history_sync_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "performances_swimmer_event" ON "performances" USING btree ("swimmer_iuf","distance","stroke","pool_size","performed_on");--> statement-breakpoint
CREATE UNIQUE INDEX "performances_unique" ON "performances" USING btree ("swimmer_iuf","distance","stroke","pool_size","performed_on","time_cs","extranat_competition_id");