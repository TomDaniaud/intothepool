CREATE TABLE "account_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"role" text DEFAULT 'classic' NOT NULL,
	"sync_alerts" text DEFAULT 'errors' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
