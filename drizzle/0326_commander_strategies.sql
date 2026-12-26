CREATE TABLE "commander_strategies" (
	"id" text PRIMARY KEY NOT NULL,
	"commander_oracle_id" uuid NOT NULL,
	"partner_oracle_id" uuid,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"role" text NOT NULL,
	"name" text NOT NULL,
	"pitch" text NOT NULL,
	"why" text NOT NULL,
	"turns" text NOT NULL,
	"early" text NOT NULL,
	"wins" text NOT NULL,
	"catch" text NOT NULL,
	"hinge_oracle_id" uuid,
	"cards" jsonb NOT NULL,
	"loaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commander_strategies_place_unique" UNIQUE NULLS NOT DISTINCT("commander_oracle_id","partner_oracle_id","position"),
	CONSTRAINT "commander_strategies_order_check" CHECK ("commander_strategies"."commander_oracle_id" < "commander_strategies"."partner_oracle_id"),
	CONSTRAINT "commander_strategies_position_check" CHECK ("commander_strategies"."position" between 1 and 3),
	CONSTRAINT "commander_strategies_kind_check" CHECK ("commander_strategies"."kind" in ('build', 'add')),
	CONSTRAINT "commander_strategies_role_check" CHECK ("commander_strategies"."role" in ('strategy', 'win', 'layer', 'flex', 'defense'))
);
--> statement-breakpoint
ALTER TABLE "flag_overrides" DROP CONSTRAINT "flag_overrides_switch_check";--> statement-breakpoint
ALTER TABLE "commander_strategies" ADD CONSTRAINT "commander_strategies_commander_oracle_id_cards_oracle_id_fk" FOREIGN KEY ("commander_oracle_id") REFERENCES "public"."cards"("oracle_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commander_strategies" ADD CONSTRAINT "commander_strategies_partner_oracle_id_cards_oracle_id_fk" FOREIGN KEY ("partner_oracle_id") REFERENCES "public"."cards"("oracle_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commander_strategies" ADD CONSTRAINT "commander_strategies_hinge_oracle_id_cards_oracle_id_fk" FOREIGN KEY ("hinge_oracle_id") REFERENCES "public"."cards"("oracle_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_overrides" ADD CONSTRAINT "flag_overrides_switch_check" CHECK ("flag_overrides"."switch" in ('ANNOUNCEMENTS_ENABLED', 'FEEDBACK_ENABLED', 'FLYER_TRIAL_ENABLED', 'FRIEND_LINKS_ENABLED', 'GUIDED_V2_ENABLED', 'HOW_DECK_WINS_ENABLED', 'LIST_CACHE_ENABLED', 'LORE_ENABLED', 'MODEL_CALLS_ENABLED', 'OPEN_SIGN_UP_ENABLED', 'PAYMENTS_ENABLED', 'PRECON_UPGRADE_ENABLED', 'PUSH_ENABLED', 'PUBLIC_DECK_LINKS_ENABLED', 'PUBLIC_LANDING_ENABLED', 'PUBLIC_PAGES_ENABLED', 'RELEASE_ENABLED', 'REWARD_CREDITS_ENABLED', 'SCAN_LAB_ENABLED', 'STORE_PREFERENCE_ENABLED', 'SUGGESTED_CHANGES_V2_ENABLED', 'STRATEGY_IDEAS_ENABLED', 'WELCOME_CREDITS_ENABLED', 'ALL_FEATURES'));