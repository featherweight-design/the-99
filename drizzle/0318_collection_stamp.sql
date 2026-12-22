-- THE ORDER OF THE THREE PARTS IS ON PURPOSE. A live upload can hold a token table and then, committing, want the stamp
-- row; taking the stamp table first and a token table second would wait on it while it waits on us. So the token tables
-- are locked first and the stamp table last, as every writer does. Among the four token tables no order is safe against
-- every writer (an edit writes the total before the printings, a revert the reverse): a token write landing in the few
-- milliseconds this holds them could deadlock, and Postgres then ends one of the two. A rerun of the build settles it.
--
-- The reader's tokens ride Collection's list, and none of their tables moved any stamp until now.
DROP TRIGGER IF EXISTS user_data_touch ON "token_ownership";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "token_ownership"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch('user_id');
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_data_touch ON "token_printing_holdings";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "token_printing_holdings"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch('user_id');
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_data_touch ON "token_hand_counts";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "token_hand_counts"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch('user_id');
--> statement-breakpoint
DROP TRIGGER IF EXISTS user_data_touch ON "token_hand_printings";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "token_hand_printings"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch('user_id');
--> statement-breakpoint
ALTER TABLE "user_data_stamps" ADD COLUMN "collection_stamp" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- A second counter in the reader's stamp row, for the lists that turn only on what the reader OWNS (Collection, Sets).
-- `stamp` keeps its meaning exactly: every table carrying the trigger moves it once per transaction. `collection_stamp`
-- moves as well, once, when the table is one of the six named below. One row, so one lock: a transaction that wrote both
-- a deck and a card takes the row it already holds, and the deferral keeps it the last lock taken (migration 0073).
--
-- It needs its own `seen` key. The reader's key is set by whichever table comes first, so a deck row before a card row
-- would otherwise return early and leave the collection's counter where it was.
CREATE OR REPLACE FUNCTION user_data_touch() RETURNS trigger AS $$
DECLARE
  owner text := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END) ->> TG_ARGV[0];
  -- Every one of these is keyed on `user_id`. `COLLECTION_STAMP_TABLES` (scripts/lib/list-cache-tables.mjs) is held to this list.
  owns boolean := TG_TABLE_NAME IN ('collection_items', 'card_art_preferences', 'token_ownership', 'token_printing_holdings', 'token_hand_counts', 'token_hand_printings');
  key text;
  seen text;
  reader text;
BEGIN
  IF owner IS NULL THEN RETURN NULL; END IF;
  key := '|' || CASE WHEN owns THEN 'collection' ELSE TG_ARGV[0] END || ':' || owner || '|';
  seen := coalesce(current_setting('the99.user_data_touched', true), '');
  IF position(key in seen) > 0 THEN RETURN NULL; END IF;
  IF TG_ARGV[0] = 'user_id' THEN
    reader := owner;
  ELSIF TG_ARGV[0] = 'deck_id' THEN
    SELECT d.user_id INTO reader FROM decks d WHERE d.id = owner::uuid;
  ELSE
    SELECT d.user_id INTO reader FROM deck_versions v JOIN decks d ON d.id = v.deck_id
      WHERE v.id = owner::uuid;
  END IF;
  IF reader IS NOT NULL THEN
    IF position('|user_id:' || reader || '|' in seen) = 0 THEN
      INSERT INTO user_data_stamps (user_id, stamp, collection_stamp) VALUES (reader, 1, owns::int)
        ON CONFLICT (user_id) DO UPDATE SET stamp = user_data_stamps.stamp + 1,
          collection_stamp = user_data_stamps.collection_stamp + owns::int;
      seen := seen || '|user_id:' || reader || '|';
    ELSIF owns THEN
      UPDATE user_data_stamps SET collection_stamp = collection_stamp + 1 WHERE user_id = reader;
    END IF;
  END IF;
  PERFORM set_config('the99.user_data_touched', seen || key, true);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
