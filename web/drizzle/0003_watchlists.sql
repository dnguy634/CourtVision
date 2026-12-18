CREATE TABLE "line_checks" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"player_id" integer NOT NULL,
	"game_date" date NOT NULL,
	"opponent" char(3) NOT NULL,
	"is_home" boolean NOT NULL,
	"line" numeric(4, 1) NOT NULL,
	"predicted_points" numeric(5, 2) NOT NULL,
	"lean" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "line_checks_user_player_date" UNIQUE("user_id","player_id","game_date"),
	CONSTRAINT "line_checks_lean_check" CHECK ("line_checks"."lean" IN ('over', 'under', 'pass'))
);
--> statement-breakpoint
CREATE TABLE "watchlist_items" (
	"user_id" text NOT NULL,
	"player_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watchlist_items_user_id_player_id_pk" PRIMARY KEY("user_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "line_checks" ADD CONSTRAINT "line_checks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line_checks" ADD CONSTRAINT "line_checks_player_id_players_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("player_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_player_id_players_player_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("player_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "line_checks_user_date_idx" ON "line_checks" USING btree ("user_id","game_date" DESC NULLS LAST);