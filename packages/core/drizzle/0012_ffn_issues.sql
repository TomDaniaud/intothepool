CREATE TABLE "ffn_issues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" text NOT NULL,
	"kind" text NOT NULL,
	"resource" text NOT NULL,
	"operation" text,
	"context" text NOT NULL,
	"message" text NOT NULL,
	"status" integer,
	"details" jsonb,
	"count" integer DEFAULT 1 NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ffn_issues_key" ON "ffn_issues" USING btree ("source","kind","resource");--> statement-breakpoint
CREATE INDEX "ffn_issues_last_seen" ON "ffn_issues" USING btree ("last_seen_at");