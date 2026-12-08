CREATE TABLE "model_versions" (
	"version" text PRIMARY KEY NOT NULL,
	"trained_at" timestamp with time zone NOT NULL,
	"test_mae" numeric(5, 2),
	"test_coverage" numeric(5, 3),
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "players" (
	"player_id" integer PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"team" char(3),
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "predictions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"player_id" integer NOT NULL,
	"game_id" text NOT NULL,
	"game_date" date NOT NULL,
	"opponent" char(3) NOT NULL,
	"is_home" boolean NOT NULL,
	"model_version" text NOT NULL,
	"predicted_points" numeric(5, 2) NOT NULL,
	"range_low" numeric(5, 2) NOT NULL,
	"range_high" numeric(5, 2) NOT NULL,
	"features" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"actual_points" smallint,
	"actual_minutes" numeric(4, 1),
	"scored_at" timestamp with time zone,
	"abs_error" numeric(5, 2) GENERATED ALWAYS AS (ABS(actual_points - predicted_points)) STORED,
	"in_range" boolean GENERATED ALWAYS AS (actual_points BETWEEN range_low AND range_high) STORED,
	CONSTRAINT "predictions_player_game_model" UNIQUE("player_id","game_id","model_version"),
	CONSTRAINT "predictions_status_check" CHECK ("predictions"."status" IN ('pending', 'scored', 'void'))
);
--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_player_id_players_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("player_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_model_version_model_versions_version_fk" FOREIGN KEY ("model_version") REFERENCES "public"."model_versions"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "predictions_status_date_idx" ON "predictions" USING btree ("status","game_date");--> statement-breakpoint
CREATE INDEX "predictions_player_date_idx" ON "predictions" USING btree ("player_id","game_date" DESC NULLS LAST);