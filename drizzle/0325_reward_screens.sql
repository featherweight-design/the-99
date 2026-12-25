ALTER TABLE "credit_grants" ADD COLUMN "announced_at" timestamp;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "rewards_hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_prefs" ADD COLUMN "launch_note_seen_at" timestamp with time zone;