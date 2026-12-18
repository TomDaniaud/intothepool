ALTER TABLE "rankings" ADD COLUMN "area" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "rankings" DROP CONSTRAINT "rankings_season_pool_size_gender_distance_stroke_age_pk";--> statement-breakpoint
ALTER TABLE "rankings" ADD CONSTRAINT "rankings_season_pool_size_gender_distance_stroke_age_area_pk" PRIMARY KEY("season","pool_size","gender","distance","stroke","age","area");
