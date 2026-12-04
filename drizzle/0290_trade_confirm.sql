ALTER TABLE "collection_history" DROP CONSTRAINT "collection_history_kind_check";--> statement-breakpoint
ALTER TABLE "trade_cards" ADD COLUMN "set_code" text;--> statement-breakpoint
ALTER TABLE "trade_cards" ADD COLUMN "collector_number" text;--> statement-breakpoint
ALTER TABLE "trade_cards" ADD COLUMN "finish" text;--> statement-breakpoint
ALTER TABLE "trade_cards" ADD COLUMN "scryfall_id" uuid;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "proposer_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "recipient_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "proposer_confirm_history_id" uuid;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "recipient_confirm_history_id" uuid;--> statement-breakpoint
ALTER TABLE "collection_history" ADD CONSTRAINT "collection_history_kind_check" CHECK ("collection_history"."kind" in ('upload_replace', 'upload_add', 'upload_sync', 'add', 'edit', 'revert', 'trade'));--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_confirmed_check" CHECK (("trades"."proposer_confirmed_at" is null and "trades"."recipient_confirmed_at" is null) or "trades"."status" = 'traded');