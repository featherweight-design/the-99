CREATE TABLE "friend_spare_shares" (
	"user_id" text NOT NULL,
	"friend_user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "friend_spare_shares_user_id_friend_user_id_pk" PRIMARY KEY("user_id","friend_user_id")
);
--> statement-breakpoint
ALTER TABLE "friend_spare_shares" ADD CONSTRAINT "friend_spare_shares_friend_links_fk" FOREIGN KEY ("user_id","friend_user_id") REFERENCES "public"."friend_links"("user_id","friend_user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "friend_spare_shares_friend_idx" ON "friend_spare_shares" USING btree ("friend_user_id");--> statement-breakpoint
-- A direct share moves its owner's data stamp, as a pod share does (0105), so a friend whose cached page keys on
-- `friendGeneration` misses when the owner shares or stops sharing with them.
DROP TRIGGER IF EXISTS user_data_touch ON "friend_spare_shares";
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "friend_spare_shares"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch('user_id');
