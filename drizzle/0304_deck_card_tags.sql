CREATE TABLE "deck_card_tags" (
	"deck_id" uuid NOT NULL,
	"oracle_id" uuid NOT NULL,
	"tag" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"removed_at" timestamp,
	CONSTRAINT "deck_card_tags_tag_shape" CHECK (char_length("deck_card_tags"."tag") between 1 and 24 and "deck_card_tags"."tag" = btrim("deck_card_tags"."tag"))
);
--> statement-breakpoint
ALTER TABLE "deck_card_tags" ADD CONSTRAINT "deck_card_tags_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_card_tags" ADD CONSTRAINT "deck_card_tags_oracle_id_cards_oracle_id_fk" FOREIGN KEY ("oracle_id") REFERENCES "public"."cards"("oracle_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deck_card_tags_card_tag_uq" ON "deck_card_tags" USING btree ("deck_id","oracle_id",lower("tag"));--> statement-breakpoint
CREATE INDEX "deck_card_tags_deck_tag_idx" ON "deck_card_tags" USING btree ("deck_id",lower("tag"));--> statement-breakpoint
-- A card that comes back by any path but Undo, Put back or a discard arrives UNTAGGED, as it arrives unlocked
-- (migration `never_cut`): tags ride the lock's lifecycle, so a removal that stays ends them. This deletes a DORMANT
-- tag row for the inserted card and never a live one. The discard and the Undos revive the rows BEFORE their insert
-- (`reviveDormantLocks`), so this finds nothing for them.
CREATE OR REPLACE FUNCTION deck_card_tags_forget_dormant() RETURNS trigger AS $$
BEGIN
  DELETE FROM deck_card_tags
  WHERE deck_id = NEW.deck_id AND oracle_id = NEW.oracle_id AND removed_at IS NOT NULL;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS deck_cards_forget_dormant_tags ON "deck_cards";
--> statement-breakpoint
CREATE TRIGGER deck_cards_forget_dormant_tags
  AFTER INSERT ON "deck_cards"
  FOR EACH ROW EXECUTE FUNCTION deck_card_tags_forget_dormant();
--> statement-breakpoint
-- The list stamp (`docs/agents/list-cache.md`): a tag write bumps the owner's stamp, keyed on the deck as deck_locks' is.
DROP TRIGGER IF EXISTS user_data_touch ON "deck_card_tags";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "deck_card_tags"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch('deck_id');
