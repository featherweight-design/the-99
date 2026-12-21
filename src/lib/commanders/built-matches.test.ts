// A search that names a commander the reader has built around says so (Hugh, 2026-12-21). Only the
// emitted SQL shows which decks count and that the ownership check reads the outer card's row.
import { describe, expect, it } from "vitest";
import { builtNameQuery } from "./built-matches";

describe("builtNameQuery", () => {
  const discover = builtNameQuery("user_1", "asmor", { ownedOnly: false }).toSQL();
  const forYou = builtNameQuery("user_1", "asmor", { ownedOnly: true }).toSQL();

  it("counts either half of a pair as built, on the reader's own decks", () => {
    expect(discover.sql).toMatch(/inner join "decks" on/);
    expect(discover.sql).toContain('"decks"."user_id" = $');
    expect(discover.sql).toContain('"decks"."commander_oracle_id" = "cards"."oracle_id"');
    expect(discover.sql).toContain('"decks"."partner_oracle_id" = "cards"."oracle_id"');
  });

  // Two decks around one commander are one match.
  it("reads each commander once", () => {
    expect(discover.sql).toMatch(/^select distinct /);
  });

  it("asks about ownership only for For you", () => {
    expect(discover.sql).not.toContain("collection_items");
    // Qualified on the outer card: unqualified, `oracle_id` would read the subquery's own column and
    // the check would hold for any collection row at all.
    expect(forYou.sql).toContain('exists (select 1 from "collection_items" ci where ci.user_id = $');
    expect(forYou.sql).toContain('ci.oracle_id = "cards".oracle_id');
  });

  it("binds the user and the pattern rather than interpolating them", () => {
    expect(forYou.params).toContain("user_1");
    expect(forYou.params).toContain("%asmor%");
    expect(forYou.sql).not.toContain("user_1");
  });
});
