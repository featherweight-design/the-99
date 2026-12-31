import { describe, expect, it } from "vitest";
import { deckIndex, deckPriceKey, foldDeckName, isDeckPriceKey, matchSealedDeck } from "./price-key";

const index = deckIndex([
  { setCode: "msc", name: "Doom Prevails" }, { setCode: "C13", name: "Power Hungry" }, { setCode: "FIC", name: "Limit Break (FINAL FANTASY VII)" },
  { setCode: "AAA", name: "Shared Name" }, { setCode: "BBB", name: "Shared Name" }, { setCode: "CM2", name: "Heavenly Inferno" }, { setCode: "CMD", name: "Heavenly Inferno" },
]);
const doom = { key: "MSC:doomprevails" };

describe("a deck's key", () => {
  it("is its set and its folded name, the same whatever a store or a list adds to it", () => {
    expect(deckPriceKey("msc", "Doom Prevails")).toBe(doom.key);
    expect(foldDeckName("Limit Break (FINAL FANTASY VII)")).toBe(foldDeckName("Limit Break"));
    expect(foldDeckName("Éowyn & Friends Collector’s Edition")).toBe("eowynandfriends");
    expect(foldDeckName("Æther Rising")).toBe(foldDeckName("Aether Rising"));
    expect(isDeckPriceKey(doom.key)).toBe(true);
    for (const bad of ["msc:doom", "MSC:", "MSC:Doom Prevails", 4, null]) expect(isDeckPriceKey(bad)).toBe(false);
  });
});

describe("matchSealedDeck", () => {
  it("reads each store's own wording, and its edition", () => {
    expect(matchSealedDeck("Marvel Super Heroes Commander Deck Doom Prevails", index)).toEqual({ ...doom, edition: "regular" });
    expect(matchSealedDeck("Marvel Super Heroes Collector's Edition Commander Deck - Doom Prevails", index)).toEqual({ ...doom, edition: "collector" });
    expect(matchSealedDeck("Commander Deck Doom Prevails Premium Edition", index, "msc")).toEqual({ ...doom, edition: "premium" });
    expect(matchSealedDeck("Commander 2013 - Power Hungry Deck", index)).toEqual({ key: "C13:powerhungry", edition: "regular" });
  });
  it("refuses what is not one deck: several, a case, less in the box, a deck we don't know", () => {
    for (const name of ["Commander Decks [Set of 4] Doom Prevails", "Commander Deck Display Doom Prevails", "Doom Prevails (Minimal Packaging)", "Commander Deck Someone Else"]) expect(matchSealedDeck(name, index)).toBeNull();
  });
  it("refuses a name two sets share unless the store names the set, and never answers for an anthology", () => {
    expect(matchSealedDeck("Commander Deck Shared Name", index)).toBeNull();
    expect(matchSealedDeck("Commander Deck Shared Name", index, "BBB")).toMatchObject({ key: "BBB:sharedname" });
    expect(matchSealedDeck("Commander Deck Heavenly Inferno", index)).toMatchObject({ key: "CMD:heavenlyinferno" });
    expect(matchSealedDeck("Commander Anthology Heavenly Inferno", index)).toBeNull();
  });
});
