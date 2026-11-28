import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Unfriend and the account purge never delete asks themselves: the cascade from `friend_links` does, both ways,
// because each ask's foreign key is its own pair's link (asker, sharer). These pin that cascade in the migration and
// in the schema snapshot drizzle-kit diffs against, so dropping it fails here rather than leaving asks behind.
const root = join(__dirname, "..", "..", "..");
const migration = readFileSync(join(root, "drizzle", "0281_spare_share_asks.sql"), "utf8");
const snapshot = JSON.parse(readFileSync(join(root, "drizzle", "meta", "0281_snapshot.json"), "utf8"));

describe("spare_share_asks (Social R3 addendum A2)", () => {
  it("cascades from the pair's own friend link", () => {
    expect(migration).toContain(
      `FOREIGN KEY ("asker_user_id","sharer_user_id") REFERENCES "public"."friend_links"("user_id","friend_user_id") ON DELETE cascade`,
    );
    expect(snapshot.tables["public.spare_share_asks"].foreignKeys).toEqual({
      spare_share_asks_friend_links_fk: {
        name: "spare_share_asks_friend_links_fk",
        tableFrom: "spare_share_asks",
        tableTo: "friend_links",
        columnsFrom: ["asker_user_id", "sharer_user_id"],
        columnsTo: ["user_id", "friend_user_id"],
        onDelete: "cascade",
        onUpdate: "no action",
      },
    });
  });

  it("admits the spare-share kind on the feed and the push outbox", () => {
    expect(migration).toMatch(/"feed_items_kind_check" CHECK \([^)]*'spare-share'/);
    expect(migration).toMatch(/"push_outbox_kind_check" CHECK \([^)]*'spare-share'/);
  });
});
