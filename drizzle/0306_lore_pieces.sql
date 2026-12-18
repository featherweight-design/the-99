CREATE TABLE "lore_pieces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"arc_id" text NOT NULL,
	"week" smallint NOT NULL,
	"publish_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"slug" text,
	"scryfall_id" uuid,
	"title" text DEFAULT '' NOT NULL,
	"hook" text DEFAULT '' NOT NULL,
	"writer" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"art_note" text DEFAULT '' NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lore_pieces_arc_week_unique" UNIQUE("arc_id","week"),
	CONSTRAINT "lore_pieces_state_check" CHECK ("lore_pieces"."state" in ('draft', 'scheduled')),
	CONSTRAINT "lore_pieces_week_check" CHECK ("lore_pieces"."week" between 1 and 12),
	CONSTRAINT "lore_pieces_title_check" CHECK (char_length("lore_pieces"."title") <= 70),
	CONSTRAINT "lore_pieces_scheduled_check" CHECK ("lore_pieces"."state" = 'draft' or ("lore_pieces"."slug" is not null and "lore_pieces"."scryfall_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "magic_story_posts" (
	"url" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"lastmod" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_fetched_at" timestamp with time zone NOT NULL,
	"match" text DEFAULT 'pending' NOT NULL,
	"set_code" text,
	"matched_at" timestamp with time zone,
	CONSTRAINT "magic_story_posts_match_check" CHECK ("magic_story_posts"."match" in ('pending', 'set', 'none') and ("magic_story_posts"."match" = 'set') = ("magic_story_posts"."set_code" is not null))
);
--> statement-breakpoint
ALTER TABLE "admin_events" DROP CONSTRAINT "admin_events_kind_check";--> statement-breakpoint
ALTER TABLE "admin_events" DROP CONSTRAINT "admin_events_fields_check";--> statement-breakpoint
CREATE UNIQUE INDEX "lore_pieces_slug_idx" ON "lore_pieces" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "lore_pieces_publish_idx" ON "lore_pieces" USING btree ("publish_at") WHERE "lore_pieces"."state" = 'scheduled';--> statement-breakpoint
CREATE INDEX "magic_story_posts_set_idx" ON "magic_story_posts" USING btree ("set_code") WHERE "magic_story_posts"."match" = 'set';--> statement-breakpoint
CREATE INDEX "magic_story_posts_pending_idx" ON "magic_story_posts" USING btree ("published_at") WHERE "magic_story_posts"."match" = 'pending';--> statement-breakpoint
ALTER TABLE "admin_events" ADD CONSTRAINT "admin_events_kind_check" CHECK ("admin_events"."kind" in ('override_set', 'override_cleared', 'group_created', 'group_renamed', 'group_described', 'member_added', 'member_removed', 'setting_set', 'group_allowance_set', 'invites_set', 'invites_topped_up', 'invite_revoked', 'account_revealed', 'group_paid_limit_set', 'credits_granted', 'purchase_block_cleared', 'flyer_code_made', 'flyer_code_revoked', 'launch_date_set', 'launch_list_exported', 'group_deleted', 'lore_piece_saved', 'lore_piece_scheduled', 'lore_piece_unscheduled', 'lore_piece_deleted', 'story_post_matched'));--> statement-breakpoint
ALTER TABLE "admin_events" ADD CONSTRAINT "admin_events_fields_check" CHECK (case "admin_events"."kind"
    when 'override_set' then "admin_events"."switch" is not null and "admin_events"."scope" is not null and "admin_events"."new_value" is not null
    when 'override_cleared' then "admin_events"."switch" is not null and "admin_events"."scope" is not null and "admin_events"."old_value" is not null
    when 'group_created' then "admin_events"."group_id" is not null and "admin_events"."new_value" is not null
    when 'group_renamed' then "admin_events"."group_id" is not null and "admin_events"."old_value" is not null and "admin_events"."new_value" is not null
    when 'group_described' then "admin_events"."group_id" is not null and ("admin_events"."old_value" is not null or "admin_events"."new_value" is not null)
    when 'member_added' then "admin_events"."group_id" is not null and "admin_events"."user_id" is not null
    when 'member_removed' then "admin_events"."group_id" is not null and "admin_events"."user_id" is not null
    when 'setting_set' then "admin_events"."setting_key" is not null and "admin_events"."setting_month" is not null and "admin_events"."new_value" is not null
    when 'group_allowance_set' then "admin_events"."group_id" is not null and ("admin_events"."old_value" is not null or "admin_events"."new_value" is not null)
    when 'invites_set' then "admin_events"."user_id" is not null and "admin_events"."old_value" is not null and "admin_events"."new_value" is not null
    when 'invites_topped_up' then "admin_events"."group_id" is not null and "admin_events"."new_value" is not null and "admin_events"."note" is not null
    when 'invite_revoked' then "admin_events"."user_id" is not null
    when 'account_revealed' then "admin_events"."user_id" is not null
    when 'group_paid_limit_set' then "admin_events"."group_id" is not null and ("admin_events"."old_value" is not null or "admin_events"."new_value" is not null)
    when 'credits_granted' then "admin_events"."user_id" is not null and "admin_events"."new_value" is not null and "admin_events"."note" is not null
    when 'purchase_block_cleared' then "admin_events"."user_id" is not null and "admin_events"."old_value" is not null
    when 'flyer_code_made' then "admin_events"."user_id" is not null and "admin_events"."new_value" is not null
    when 'flyer_code_revoked' then "admin_events"."user_id" is not null and "admin_events"."old_value" is not null
    when 'launch_date_set' then "admin_events"."old_value" is not null or "admin_events"."new_value" is not null
    when 'launch_list_exported' then true
    when 'group_deleted' then "admin_events"."group_id" is not null and "admin_events"."old_value" is not null
    when 'lore_piece_saved' then "admin_events"."note" is not null and "admin_events"."new_value" is not null
    when 'lore_piece_scheduled' then "admin_events"."note" is not null and "admin_events"."new_value" is not null
    when 'lore_piece_unscheduled' then "admin_events"."note" is not null and "admin_events"."old_value" is not null
    when 'lore_piece_deleted' then "admin_events"."note" is not null and "admin_events"."old_value" is not null
    when 'story_post_matched' then "admin_events"."note" is not null and "admin_events"."new_value" is not null
  end);