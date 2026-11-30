ALTER TABLE "follows" ADD COLUMN "muted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "follows" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;