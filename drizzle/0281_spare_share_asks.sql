CREATE TABLE "spare_share_asks" (
	"asker_user_id" text NOT NULL,
	"sharer_user_id" text NOT NULL,
	"ask_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "spare_share_asks_asker_user_id_sharer_user_id_pk" PRIMARY KEY("asker_user_id","sharer_user_id")
);
--> statement-breakpoint
ALTER TABLE "feed_items" DROP CONSTRAINT "feed_items_kind_check";--> statement-breakpoint
ALTER TABLE "push_outbox" DROP CONSTRAINT "push_outbox_kind_check";--> statement-breakpoint
ALTER TABLE "spare_share_asks" ADD CONSTRAINT "spare_share_asks_friend_links_fk" FOREIGN KEY ("asker_user_id","sharer_user_id") REFERENCES "public"."friend_links"("user_id","friend_user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "spare_share_asks_sharer_idx" ON "spare_share_asks" USING btree ("sharer_user_id");--> statement-breakpoint
ALTER TABLE "feed_items" ADD CONSTRAINT "feed_items_kind_check" CHECK ("feed_items"."kind" in ('price-drop', 'trade-match', 'spare-request', 'trade', 'combo', 'spare-share'));--> statement-breakpoint
ALTER TABLE "push_outbox" ADD CONSTRAINT "push_outbox_kind_check" CHECK ("push_outbox"."kind" in ('new-set', 'new-precon', 'price-drop', 'trade-match', 'spare-request', 'trade', 'combo', 'spare-share', 'secret-lair', 'commander-decklists', 'wizards-news', 'rule_zero_seat', 'rule_zero_log'));