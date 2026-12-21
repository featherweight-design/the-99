ALTER TABLE "guided_builds" ADD COLUMN "ready_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "guided_intro_seen_at" timestamp with time zone;--> statement-breakpoint
-- Runs that finished before the gate existed were already seen: none takes over its deck's page.
UPDATE "guided_builds" SET "ready_seen_at" = now() WHERE "status" <> 'pending';
