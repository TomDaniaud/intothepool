CREATE TABLE "rankings" (
	"season" smallint NOT NULL,
	"pool_size" "pool_size" NOT NULL,
	"gender" "gender" NOT NULL,
	"distance" smallint NOT NULL,
	"stroke" "stroke" NOT NULL,
	"age" smallint NOT NULL,
	"total" integer NOT NULL,
	"rows" jsonb NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	"field" jsonb,
	"field_read_at" timestamp with time zone,
	CONSTRAINT "rankings_season_pool_size_gender_distance_stroke_age_pk" PRIMARY KEY("season","pool_size","gender","distance","stroke","age")
);
--> statement-breakpoint
ALTER TABLE "performances" ADD COLUMN "splits" jsonb;