ALTER TABLE "guided_builds" ADD COLUMN "ready_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "guided_intro_seen_at" timestamp with time zone;--> statement-breakpoint
-- Drafted runs that finished before the gate existed were already seen: none takes over its deck's page. Draft runs only
-- (the column stays null on a swaps run), and only testers with the v2 switch have one, so the stamp trigger fires for few.
UPDATE "guided_builds" SET "ready_seen_at" = now() WHERE "kind" = 'draft' AND "status" <> 'pending';
