ALTER TABLE "printings" ADD COLUMN "flavor_text" text;--> statement-breakpoint
ALTER TABLE "printings" ADD COLUMN "artist" text;--> statement-breakpoint
ALTER TABLE "printings" ADD COLUMN "artist_ids" uuid[];--> statement-breakpoint
ALTER TABLE "printings" ADD COLUMN "story_spotlight" boolean;