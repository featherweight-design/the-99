ALTER TABLE "fill_passes" DROP CONSTRAINT "fill_passes_kind_check";--> statement-breakpoint
ALTER TABLE "fill_passes" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "fill_passes" ADD COLUMN "strategy_label" text;--> statement-breakpoint
ALTER TABLE "fill_passes" ADD COLUMN "cuts" jsonb;--> statement-breakpoint
ALTER TABLE "guided_builds" ADD COLUMN "plan" jsonb;--> statement-breakpoint
ALTER TABLE "fill_passes" ADD CONSTRAINT "fill_passes_origin_check" CHECK ("fill_passes"."origin" is null or "fill_passes"."origin" in ('create', 'player'));--> statement-breakpoint
ALTER TABLE "fill_passes" ADD CONSTRAINT "fill_passes_kind_check" CHECK ("fill_passes"."kind" in ('seed', 'top_off', 'guided'));--> statement-breakpoint
-- Backfill (guided polish B1): the create writes its seed and its residual top-off in one transaction, so they share
-- created_at (now() is the transaction's start). Every other top-off is a Choose the last N pass the player picked.
UPDATE "fill_passes" SET "origin" = 'create' WHERE "kind" = 'seed';--> statement-breakpoint
UPDATE "fill_passes" t SET "origin" = CASE WHEN EXISTS (
  SELECT 1 FROM "fill_passes" s WHERE s."deck_id" = t."deck_id" AND s."kind" = 'seed' AND s."created_at" = t."created_at"
) THEN 'create' ELSE 'player' END WHERE t."kind" = 'top_off';
