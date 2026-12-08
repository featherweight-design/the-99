CREATE TABLE "token_hand_counts" (
	"user_id" text NOT NULL,
	"token_oracle_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "token_hand_counts_user_id_token_oracle_id_pk" PRIMARY KEY("user_id","token_oracle_id"),
	CONSTRAINT "token_hand_counts_quantity_nonneg" CHECK ("token_hand_counts"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "token_hand_printings" (
	"user_id" text NOT NULL,
	"token_printing_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "token_hand_printings_user_id_token_printing_id_pk" PRIMARY KEY("user_id","token_printing_id"),
	CONSTRAINT "token_hand_printings_quantity_nonneg" CHECK ("token_hand_printings"."quantity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "collection_history" ADD COLUMN "token_rows" jsonb;--> statement-breakpoint
ALTER TABLE "token_hand_counts" ADD CONSTRAINT "token_hand_counts_token_oracle_id_tokens_oracle_id_fk" FOREIGN KEY ("token_oracle_id") REFERENCES "public"."tokens"("oracle_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_hand_printings" ADD CONSTRAINT "token_hand_printings_printing_fk" FOREIGN KEY ("token_printing_id") REFERENCES "public"."token_printings"("scryfall_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Hand marks move to the hand layer: copy each `manual` ownership row, then delete it (the code stops writing the source).
INSERT INTO "token_hand_counts" ("user_id", "token_oracle_id", "quantity", "updated_at")
SELECT "user_id", "token_oracle_id", "quantity", "updated_at" FROM "token_ownership" WHERE "source" = 'manual'
ON CONFLICT DO NOTHING;--> statement-breakpoint
DELETE FROM "token_ownership" WHERE "source" = 'manual';
