ALTER TABLE "cards" ADD COLUMN "unreleased" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Backfill until the next card ingest writes it from Scryfall: a card that is not Commander-legal and has printings,
-- every one of them in a set whose release date is still ahead. An undated set reads as not out.
UPDATE "cards" c SET "unreleased" = true
WHERE NOT c."commander_legal"
  AND EXISTS (SELECT 1 FROM "printings" p WHERE p."oracle_id" = c."oracle_id")
  AND NOT EXISTS (
    SELECT 1 FROM "printings" p JOIN "sets" s ON s."code" = p."set_code"
    WHERE p."oracle_id" = c."oracle_id" AND s."released_at" <= current_date
  )
  AND NOT EXISTS (
    SELECT 1 FROM "printings" p WHERE p."oracle_id" = c."oracle_id"
      AND NOT EXISTS (SELECT 1 FROM "sets" s WHERE s."code" = p."set_code")
  );
