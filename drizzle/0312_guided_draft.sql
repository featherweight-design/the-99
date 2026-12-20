ALTER TABLE "guided_builds" ADD COLUMN "kind" text DEFAULT 'swaps' NOT NULL;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "start_deck" jsonb;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "draft" jsonb;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "draft_applied" jsonb;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD CONSTRAINT "guided_builds_kind_check" CHECK ("guided_builds"."kind" in ('swaps', 'draft'));