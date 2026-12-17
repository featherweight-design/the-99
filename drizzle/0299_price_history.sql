CREATE TABLE "price_history" (
	"scryfall_id" uuid NOT NULL,
	"store" text NOT NULL,
	"day" date NOT NULL,
	"price_cents" integer,
	"price_cents_foil" integer,
	"price_cents_etched" integer,
	CONSTRAINT "price_history_scryfall_id_store_day_pk" PRIMARY KEY("scryfall_id","store","day"),
	CONSTRAINT "price_history_store_check" CHECK ("price_history"."store" in ('manapool', 'tcgplayer', 'cardkingdom'))
);
--> statement-breakpoint
CREATE INDEX "price_history_store_day_idx" ON "price_history" USING btree ("store","day");