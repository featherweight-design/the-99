import { describe, expect, it } from "vitest";
import { db } from "../../db";
import type { BrowseListCard } from "./browse";
import { printedRarityQuery } from "./printed-rarity";
import { rarityKey, withPrintedRarity } from "./with-printed-rarity";

const card = (over: Partial<BrowseListCard> = {}): BrowseListCard => ({
  oracleId: "o1", name: "Sacred Foundry", typeLine: "Land", manaCost: null, rarity: "rare", colorIdentity: [], imageUri: null,
  printedName: null, quantity: 1, setCounts: [["EXP", 1]], primarySetCode: "EXP", ...over,
});

describe("the drawn printing's rarity", () => {
  it("replaces the card's for the set it draws, and only there", () => {
    const rarities = { [rarityKey("o1", "exp")]: "mythic" };
    const other = card({ primarySetCode: "RAV" });
    const [exp, rav] = withPrintedRarity([card(), other], rarities);
    expect(exp).toMatchObject({ rarity: "mythic", printedRarity: "mythic" });
    expect(rav).toBe(other);
  });

  it("colors a special printing and sorts it by the card's own", () => {
    expect(withPrintedRarity([card()], { [rarityKey("o1", "EXP")]: "special" })[0]).toMatchObject({ rarity: "rare", printedRarity: "special" });
  });

  it("hands back the same list with nothing to change, and leaves a token alone", () => {
    const cards = [card()];
    expect(withPrintedRarity(cards, null)).toBe(cards);
    expect(withPrintedRarity(cards, {})).toBe(cards);
    const token = card({ kind: "token" });
    expect(withPrintedRarity([token], { [rarityKey("o1", "EXP")]: "mythic" })[0]).toBe(token);
  });

  it("reads the reader's own holdings, the exact printing before its set's representative", () => {
    const { sql, params } = printedRarityQuery(db, "u1").toSQL();
    const printed = 'coalesce("exact_printing"."rarity", "representative_printing"."rarity")';
    expect(sql).toContain(`(${printed} <> "cards"."rarity" or ${printed} in ('special', 'bonus'))`);
    expect(sql).toContain('"collection_items"."user_id" = ');
    expect(params).toContain("u1");
  });
});
