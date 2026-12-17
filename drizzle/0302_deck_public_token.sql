CREATE TABLE "deck_public_tokens_retired" (
	"token" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "flag_overrides" DROP CONSTRAINT "flag_overrides_switch_check";--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "public_token" text;--> statement-breakpoint
CREATE UNIQUE INDEX "decks_public_token_key" ON "decks" USING btree ("public_token");--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_public_token_shape" CHECK ("decks"."public_token" is null or "decks"."public_token" ~ '^[A-Za-z0-9_-]{12}$');--> statement-breakpoint
ALTER TABLE "flag_overrides" ADD CONSTRAINT "flag_overrides_switch_check" CHECK ("flag_overrides"."switch" in ('ANNOUNCEMENTS_ENABLED', 'FEEDBACK_ENABLED', 'FLYER_TRIAL_ENABLED', 'FRIEND_LINKS_ENABLED', 'LIST_CACHE_ENABLED', 'MODEL_CALLS_ENABLED', 'PAYMENTS_ENABLED', 'PRECON_UPGRADE_ENABLED', 'PUSH_ENABLED', 'PUBLIC_DECK_LINKS_ENABLED', 'PUBLIC_LANDING_ENABLED', 'PUBLIC_PAGES_ENABLED', 'SCAN_LAB_ENABLED', 'STORE_PREFERENCE_ENABLED', 'SUGGESTED_CHANGES_V2_ENABLED', 'WELCOME_CREDITS_ENABLED', 'ALL_FEATURES'));--> statement-breakpoint
-- A public link token is live once (public deck link L5): when a deck's token is replaced, set to null, or its deck is
-- deleted (the owner's delete, the account purge), the old token is retired in the same statement, and
-- `setDeckPublicToken` refuses a retired token, so an ended link 404s for good and nobody can take its address.
CREATE OR REPLACE FUNCTION deck_public_token_retire() RETURNS trigger AS $$
BEGIN
  IF OLD.public_token IS NOT NULL AND (TG_OP = 'DELETE' OR NEW.public_token IS DISTINCT FROM OLD.public_token) THEN
    INSERT INTO deck_public_tokens_retired (token) VALUES (OLD.public_token) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS decks_public_token_retire ON "decks";
--> statement-breakpoint
CREATE TRIGGER decks_public_token_retire
  AFTER UPDATE OF public_token OR DELETE ON "decks"
  FOR EACH ROW EXECUTE FUNCTION deck_public_token_retire();
