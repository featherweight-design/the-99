import { describe, expect, it } from "vitest";
import { sameSiblings, siblingCards, type SiblingCard } from "./card-detail-context";

const cell = (n: string, over: Partial<SiblingCard> = {}): SiblingCard => ({
  oracleId: `o-${n}`, name: `Card ${n}`, imageUri: `https://cards.scryfall.io/normal/${n}.jpg`,
  printing: { setCode: "FRA", collectorNumber: n, imageUri: `https://cards.scryfall.io/normal/${n}.jpg`, backImageUri: null, scryfallId: `s-${n}` },
  ...over,
});

describe("sameSiblings", () => {
  it("holds for a fresh array that says the same thing, so re-filing a list on a swipe re-renders nothing", () => {
    expect(sameSiblings([cell("1"), cell("2")], [cell("1"), cell("2")])).toBe(true);
    const list = [cell("1")];
    expect(sameSiblings(list, list)).toBe(true);
    expect(sameSiblings(siblingCards(["o-1", "o-2"]), siblingCards(["o-1", "o-2"]))).toBe(true);
  });

  it("fails on any change a page reads: order, length, printing, art", () => {
    expect(sameSiblings([cell("1"), cell("2")], [cell("2"), cell("1")])).toBe(false);
    expect(sameSiblings([cell("1")], [cell("1"), cell("2")])).toBe(false);
    expect(sameSiblings([cell("1")], [{ ...cell("301"), oracleId: "o-1", name: "Card 1", imageUri: cell("1").imageUri }])).toBe(false);
    expect(sameSiblings([cell("1")], [cell("1", { imageUri: null })])).toBe(false);
  });
});
