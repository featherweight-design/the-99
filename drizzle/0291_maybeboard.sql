CREATE TABLE "deck_maybe_cards" (
	"deck_id" uuid NOT NULL,
	"oracle_id" uuid NOT NULL,
	"added_at" timestamp DEFAULT now() NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "deck_maybe_cards_deck_id_oracle_id_pk" PRIMARY KEY("deck_id","oracle_id"),
	CONSTRAINT "deck_maybe_cards_source_check" CHECK ("deck_maybe_cards"."source" in ('search', 'details', 'cuts', 'suggested'))
);
--> statement-breakpoint
ALTER TABLE "deck_maybe_cards" ADD CONSTRAINT "deck_maybe_cards_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deck_maybe_cards" ADD CONSTRAINT "deck_maybe_cards_oracle_id_cards_oracle_id_fk" FOREIGN KEY ("oracle_id") REFERENCES "public"."cards"("oracle_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- "Never in the list if in the 99" is held here, the one place every add to a deck passes through: the add
-- panel, a fill, a tuning apply, a restore, an import. An insert into deck_cards deletes the matching
-- Maybeboard row for that deck. It costs one primary-key lookup per inserted row (a restore or import of ~100
-- rows is ~100 point deletes, nothing the insert itself does not already cost). An upsert onto a row that
-- still exists fires no insert trigger, which is safe for a singleton (a card in the deck is never on the box);
-- a basic land stacked by an update is covered by the read in src/lib/decks/maybe.ts.
CREATE OR REPLACE FUNCTION deck_maybe_forget_added() RETURNS trigger AS $$
BEGIN
  DELETE FROM deck_maybe_cards
  WHERE deck_id = NEW.deck_id AND oracle_id = NEW.oracle_id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS deck_cards_forget_maybe ON "deck_cards";
--> statement-breakpoint
CREATE TRIGGER deck_cards_forget_maybe
  AFTER INSERT ON "deck_cards"
  FOR EACH ROW EXECUTE FUNCTION deck_maybe_forget_added();
