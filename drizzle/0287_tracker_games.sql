CREATE TABLE "tracker_games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deck_id" uuid,
	"seat_count" integer NOT NULL,
	"place" integer NOT NULL,
	"hidden_at" timestamp with time zone,
	CONSTRAINT "tracker_games_seat_count_check" CHECK ("tracker_games"."seat_count" between 2 and 8),
	CONSTRAINT "tracker_games_place_check" CHECK ("tracker_games"."place" between 1 and "tracker_games"."seat_count")
);
--> statement-breakpoint
ALTER TABLE "deck_games" ADD COLUMN "tracker_game_id" uuid;--> statement-breakpoint
ALTER TABLE "tracker_games" ADD CONSTRAINT "tracker_games_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tracker_games_user_started_idx" ON "tracker_games" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "tracker_games_user_saved_idx" ON "tracker_games" USING btree ("user_id","saved_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "deck_games" ADD CONSTRAINT "deck_games_tracker_game_id_tracker_games_id_fk" FOREIGN KEY ("tracker_game_id") REFERENCES "public"."tracker_games"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deck_games_tracker_game_idx" ON "deck_games" USING btree ("tracker_game_id") WHERE "deck_games"."tracker_game_id" is not null;