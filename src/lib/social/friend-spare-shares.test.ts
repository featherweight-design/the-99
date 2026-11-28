import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Unfriend and the account purge never delete direct spare shares themselves: the cascade from `friend_links` does,
// both ways, because each share's foreign key is its own pair's link. These pin that cascade in the migration and in
// the schema snapshot drizzle-kit diffs against, so dropping it fails here rather than leaving shares behind.
const root = join(__dirname, "..", "..", "..");
const migration = readFileSync(join(root, "drizzle", "0280_friend_spare_shares.sql"), "utf8");
const snapshot = JSON.parse(readFileSync(join(root, "drizzle", "meta", "0280_snapshot.json"), "utf8"));

describe("friend_spare_shares (Social R3 addendum)", () => {
  it("cascades from the pair's own friend link", () => {
    expect(migration).toContain(
      `FOREIGN KEY ("user_id","friend_user_id") REFERENCES "public"."friend_links"("user_id","friend_user_id") ON DELETE cascade`,
    );
    expect(snapshot.tables["public.friend_spare_shares"].foreignKeys).toEqual({
      friend_spare_shares_friend_links_fk: {
        name: "friend_spare_shares_friend_links_fk",
        tableFrom: "friend_spare_shares",
        tableTo: "friend_links",
        columnsFrom: ["user_id", "friend_user_id"],
        columnsTo: ["user_id", "friend_user_id"],
        onDelete: "cascade",
        onUpdate: "no action",
      },
    });
  });

  it("moves the owner's data stamp, deferred, on every write", () => {
    expect(migration).toMatch(/CREATE CONSTRAINT TRIGGER user_data_touch AFTER INSERT OR UPDATE OR DELETE ON "friend_spare_shares"\s+DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION user_data_touch\('user_id'\)/);
  });
});
