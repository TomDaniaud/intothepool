ALTER TABLE "competitions" ADD COLUMN "listed_swimmers" integer;--> statement-breakpoint
ALTER TABLE "competitions" ADD COLUMN "indexed_swimmers" integer;--> statement-breakpoint
ALTER TABLE "competitions" ADD COLUMN "participants_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "competitions" ADD COLUMN "programme_synced_at" timestamp with time zone;