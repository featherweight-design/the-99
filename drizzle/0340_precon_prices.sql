CREATE TABLE "precon_alerts" (
	"user_id" text NOT NULL,
	"deck_key" text NOT NULL,
	"edition" text NOT NULL,
	"deck_name" text NOT NULL,
	"target_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "precon_alerts_user_id_deck_key_edition_pk" PRIMARY KEY("user_id","deck_key","edition"),
	CONSTRAINT "precon_alerts_edition_check" CHECK ("precon_alerts"."edition" in ('regular', 'premium', 'collector')),
	CONSTRAINT "precon_alerts_target_check" CHECK ("precon_alerts"."target_cents" between 1 and 10000000)
);
--> statement-breakpoint
CREATE TABLE "precon_prices" (
	"deck_key" text NOT NULL,
	"edition" text NOT NULL,
	"store" text NOT NULL,
	"day" date NOT NULL,
	"price_cents" integer NOT NULL,
	"market_cents" integer,
	"quantity" integer,
	"inside_cents" integer,
	"url" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "precon_prices_deck_key_edition_store_day_pk" PRIMARY KEY("deck_key","edition","store","day"),
	CONSTRAINT "precon_prices_edition_check" CHECK ("precon_prices"."edition" in ('regular', 'premium', 'collector')),
	CONSTRAINT "precon_prices_store_check" CHECK ("precon_prices"."store" in ('manapool', 'tcgplayer', 'cardkingdom')),
	CONSTRAINT "precon_prices_price_check" CHECK ("precon_prices"."price_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "flag_overrides" DROP CONSTRAINT "flag_overrides_switch_check";--> statement-breakpoint
CREATE INDEX "precon_prices_store_day_idx" ON "precon_prices" USING btree ("store","day");--> statement-breakpoint
ALTER TABLE "flag_overrides" ADD CONSTRAINT "flag_overrides_switch_check" CHECK ("flag_overrides"."switch" in ('ANNOUNCEMENTS_ENABLED', 'ARCHIDEKT_LINKS_ENABLED', 'COLLECTION_SAME_INFO_ENABLED', 'FEATURE_POSTS_ENABLED', 'FEEDBACK_ENABLED', 'FLYER_TRIAL_ENABLED', 'FRIEND_LINKS_ENABLED', 'GUIDED_V2_ENABLED', 'HOW_DECK_WINS_ENABLED', 'LIST_CACHE_ENABLED', 'LORE_ENABLED', 'MODEL_CALLS_ENABLED', 'NEW_CARDS_ENABLED', 'OPEN_SIGN_UP_ENABLED', 'PAYMENTS_ENABLED', 'PRECON_UPGRADE_ENABLED', 'PUSH_ENABLED', 'PUBLIC_DECK_LINKS_ENABLED', 'PUBLIC_LANDING_ENABLED', 'PUBLIC_PAGES_ENABLED', 'RELEASE_ENABLED', 'REWARD_CREDITS_ENABLED', 'SCAN_LAB_ENABLED', 'STORE_PREFERENCE_ENABLED', 'SUGGESTED_CHANGES_V2_ENABLED', 'PRECON_PRICES_ENABLED', 'SCANNER_RELEASE_ENABLED', 'STACK_GUIDE_ENABLED', 'STRATEGY_IDEAS_ENABLED', 'WELCOME_CREDITS_ENABLED', 'ALL_FEATURES'));