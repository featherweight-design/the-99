CREATE TABLE "commander_reads" (
	"key" text PRIMARY KEY NOT NULL,
	"read" jsonb NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flag_overrides" DROP CONSTRAINT "flag_overrides_switch_check";--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "stage" text;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "stage_facts" jsonb;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "themes" jsonb;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "facts" jsonb;--> statement-breakpoint
ALTER TABLE "flag_overrides" ADD CONSTRAINT "flag_overrides_switch_check" CHECK ("flag_overrides"."switch" in ('ANNOUNCEMENTS_ENABLED', 'FEEDBACK_ENABLED', 'FLYER_TRIAL_ENABLED', 'FRIEND_LINKS_ENABLED', 'GUIDED_V2_ENABLED', 'LIST_CACHE_ENABLED', 'LORE_ENABLED', 'MODEL_CALLS_ENABLED', 'PAYMENTS_ENABLED', 'PRECON_UPGRADE_ENABLED', 'PUSH_ENABLED', 'PUBLIC_DECK_LINKS_ENABLED', 'PUBLIC_LANDING_ENABLED', 'PUBLIC_PAGES_ENABLED', 'RELEASE_ENABLED', 'SCAN_LAB_ENABLED', 'STORE_PREFERENCE_ENABLED', 'SUGGESTED_CHANGES_V2_ENABLED', 'WELCOME_CREDITS_ENABLED', 'ALL_FEATURES'));