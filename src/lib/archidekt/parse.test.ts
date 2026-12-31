import { describe, expect, it } from "vitest";
import { parseArchidektDeck } from "./parse";

const entry = (name: string, categories: string[], over: Record<string, unknown> = {}) => ({
  quantity: 1,
  modifier: "Normal",
  categories,
  card: { uid: `id-${name}`, collectorNumber: "284", edition: { editioncode: "LTC" }, oracleCard: { name } },
  ...over,
});
const deck = (cards: unknown[], over: Record<string, unknown> = {}) => ({
  name: "Father and son",
  categories: [
    { name: "Commander", includedInDeck: true },
    { name: "Ramp", includedInDeck: true },
    { name: "Cut list", includedInDeck: false },
    { name: "Sideboard", includedInDeck: true },
  ],
  cards,
  ...over,
});

describe("parseArchidektDeck", () => {
  it("reads a card with its printing, finish, and quantity", () => {
    const out = parseArchidektDeck(deck([entry("Sol Ring", ["Ramp"], { quantity: 2, modifier: "Foil" })]));
    expect(out?.rows).toEqual([
      { name: "Sol Ring", setCode: "ltc", collectorNumber: "284", quantity: 2, scryfallId: "id-sol ring", finish: "foil", condition: null, line: 1 },
    ]);
    expect(out?.name).toBe("Father and son");
  });

  it("marks both of a pair as commanders", () => {
    const out = parseArchidektDeck(deck([entry("Sol Ring", ["Ramp"]), entry("Atreus", ["Commander"]), entry("Kratos", ["Commander"])]));
    expect([...(out?.commanderLines ?? [])]).toEqual([2, 3]);
  });

  it("leaves out the sideboard, the maybeboard, and any category kept out of the deck, by a card's first category", () => {
    const out = parseArchidektDeck(
      deck([
        entry("A", ["Sideboard"]),
        entry("B", ["Maybeboard", "Ramp"]),
        entry("C", ["Cut list"]),
        entry("D", ["Ramp", "Cut list"]),
        entry("E", []),
        entry("F", ["Ramp"], { quantity: 0 }),
      ]),
    );
    expect(out?.rows.map((r) => [r.name, r.line])).toEqual([["D", 1], ["E", 2]]);
  });

  it("cleans a name to what a deck may be called, and to nothing when nothing is left", () => {
    expect(parseArchidektDeck(deck([], { name: ` a\u0000\nb${"x".repeat(300)}` }))?.name).toMatch(/^a bx{117}$/);
    expect(parseArchidektDeck(deck([], { name: null }))?.name).toBe("");
  });

  it("reads anything it does not know as no deck, never as a smaller one", () => {
    expect(parseArchidektDeck(null)).toBeNull();
    expect(parseArchidektDeck([])).toBeNull();
    expect(parseArchidektDeck({ name: "x" })).toBeNull();
    expect(parseArchidektDeck(deck([entry("Sol Ring", ["Ramp"]), { quantity: 1 }]))).toBeNull();
    expect(parseArchidektDeck(deck([entry("Sol Ring", ["Ramp"], { quantity: "1" })]))).toBeNull();
    expect(parseArchidektDeck(deck([entry("", ["Ramp"])]))).toBeNull();
  });
});
