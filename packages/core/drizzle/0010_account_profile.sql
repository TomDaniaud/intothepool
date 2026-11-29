ALTER TABLE "account_settings" ADD COLUMN "profile" text;--> statement-breakpoint
ALTER TABLE "account_settings" ADD COLUMN "swimmer_iuf" text;--> statement-breakpoint
ALTER TABLE "account_settings" ADD COLUMN "notifications" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "account_settings" ADD CONSTRAINT "account_settings_swimmer_iuf_swimmers_iuf_fk" FOREIGN KEY ("swimmer_iuf") REFERENCES "public"."swimmers"("iuf") ON DELETE set null ON UPDATE no action;