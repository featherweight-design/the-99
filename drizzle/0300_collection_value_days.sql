CREATE TABLE "collection_value_days" (
	"user_id" text NOT NULL,
	"store" text NOT NULL,
	"day" date NOT NULL,
	"value_cents" bigint NOT NULL,
	"price_move_cents" bigint NOT NULL,
	"priced_copies" integer NOT NULL,
	"copies" integer NOT NULL,
	CONSTRAINT "collection_value_days_user_id_store_day_pk" PRIMARY KEY("user_id","store","day"),
	CONSTRAINT "collection_value_days_store_check" CHECK ("collection_value_days"."store" in ('manapool', 'tcgplayer', 'cardkingdom'))
);
--> statement-breakpoint
CREATE INDEX "collection_value_days_store_day_idx" ON "collection_value_days" USING btree ("store","day");