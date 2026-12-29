CREATE TABLE "manapool_sealed_prices" (
	"product_id" uuid NOT NULL,
	"language_id" text NOT NULL,
	"day" date NOT NULL,
	"low_price_cents" integer,
	"market_price_cents" integer,
	"available_quantity" integer NOT NULL,
	CONSTRAINT "manapool_sealed_prices_product_id_language_id_day_pk" PRIMARY KEY("product_id","language_id","day")
);
--> statement-breakpoint
CREATE TABLE "manapool_sealed_products" (
	"product_id" uuid NOT NULL,
	"language_id" text NOT NULL,
	"name" text NOT NULL,
	"set_code" text,
	"tcgplayer_product_id" integer,
	"url" text,
	"as_of" timestamp with time zone NOT NULL,
	CONSTRAINT "manapool_sealed_products_product_id_language_id_pk" PRIMARY KEY("product_id","language_id")
);
