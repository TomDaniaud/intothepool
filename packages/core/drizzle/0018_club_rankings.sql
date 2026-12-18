CREATE TABLE "club_rankings" (
	"club_id" text NOT NULL,
	"season" smallint NOT NULL,
	"pool_size" "pool_size" NOT NULL,
	"gender" "gender" NOT NULL,
	"content" jsonb NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "club_rankings_club_id_season_pool_size_gender_pk" PRIMARY KEY("club_id","season","pool_size","gender")
);
