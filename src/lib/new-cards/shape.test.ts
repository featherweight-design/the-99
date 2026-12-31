import { describe, expect, it } from "vitest";
import { shapeNewCards, SYNERGY_MIN, THEME_MIN, withPlaced, type ShapeCard, type ShapeDeck } from "./shape";

const card = (id: string, colors: string[] = ["R"]): ShapeCard => ({ id, name: id, image: null, colors });
const deck = (id: string, identity: string[] = ["R"]): ShapeDeck => ({ id, name: id, commanders: ["Krenko, Mob Boss"], identity });
const grid = <V,>(rows: Record<string, Record<string, V>>) => new Map(Object.entries(rows).map(([d, r]) => [d, new Map(Object.entries(r))]));
type Input = Parameters<typeof shapeNewCards>[0];
const shape = (over: Partial<Input>) => shapeNewCards({
  cards: [], decks: [], synergy: new Map(), combos: new Map(), themeOf: () => null, parked: new Set(), leads: [], ...over,
});

describe("shapeNewCards", () => {
  it("puts a card under one deck, the one that wants it most, and counts the others", () => {
    const read = shape({ cards: [card("a")], decks: [deck("one"), deck("two")], synergy: grid({ one: { a: 0.2 }, two: { a: 0.4 } }) });
    expect(read.decks.map((d) => [d.id, d.cards.map((c) => [c.id, c.more])])).toEqual([["two", [["a", 1]]]]);
    expect([read.fit, read.all, read.rest]).toEqual([1, 1, []]);
  });

  it("puts a combo ahead of any play figure, and names the other piece", () => {
    const read = shape({
      cards: [card("a")], decks: [deck("one"), deck("two")], synergy: grid({ one: { a: 0.9 } }),
      combos: grid({ two: { a: { id: "p", name: "Polyraptor", image: null } } }),
    });
    expect(read.decks[0]).toMatchObject({ id: "two", cards: [{ reason: { kind: "combo", with: { id: "p", name: "Polyraptor", image: null } }, more: 1 }] });
  });

  it("leaves a card below the line, or outside the deck's colors, with the rest", () => {
    const read = shape({ cards: [card("low"), card("blue", ["U"])], decks: [deck("one")], synergy: grid({ one: { low: SYNERGY_MIN - 0.01, blue: 0.9 } }) });
    expect(read.decks).toEqual([]);
    expect(read.rest.map((c) => c.id)).toEqual(["blue", "low"]);
  });

  it("never matches on a label alone: a label only words the reason, and only with enough of its kind", () => {
    const themeOf = (id: string) => ({ theme: "drain" as const, n: id === "few" ? THEME_MIN - 1 : THEME_MIN });
    const read = shape({ cards: [card("few"), card("many"), card("none")], decks: [deck("one")], synergy: grid({ one: { few: 0.3, many: 0.2 } }), themeOf: themeOf as Input["themeOf"] });
    expect(read.decks[0]!.cards.map((c) => [c.id, c.reason.kind])).toEqual([["few", "plays"], ["many", "theme"]]);
    expect(read.rest.map((c) => c.id)).toEqual(["none"]);
  });

  it("orders decks by how many cards they take, and marks what is on the Maybeboard", () => {
    const read = shape({
      cards: [card("a"), card("b"), card("c")], decks: [deck("small"), deck("big")],
      synergy: grid({ small: { a: 0.9 }, big: { b: 0.2, c: 0.3 } }), parked: new Set(["big:b"]),
    });
    expect(read.decks.map((d) => d.id)).toEqual(["big", "small"]);
    expect(read.decks[0]!.cards.map((c) => [c.id, c.parked])).toEqual([["c", false], ["b", true]]);
  });

  it("keeps a card that could lead a deck out of the rest, highest Fit first", () => {
    const lead = (id: string, fit: number) => ({ id, slug: id, name: id, art: null, fit });
    const read = shape({ cards: [card("a"), card("b")], leads: [lead("a", 50), lead("b", 70)] });
    expect(read.leads.map((l) => l.id)).toEqual(["b", "a"]);
    expect([read.rest, read.hasDeck]).toEqual([[], false]);
  });
});

describe("withPlaced", () => {
  const read = shape({
    cards: [card("a"), card("b"), card("c"), card("d")], decks: [deck("one"), deck("two")],
    synergy: grid({ one: { a: 0.4, b: 0.3 }, two: { c: 0.3 } }), parked: new Set(["one:a"]),
  });

  it("drops what a deck has taken, box and all, and reads the Maybeboards afresh", () => {
    const next = withPlaced(read, { taken: ["c", "d"], parked: ["one:b"] }, new Set());
    expect(next.decks.map((d) => [d.id, d.cards.map((c) => [c.id, c.parked])])).toEqual([["one", [["a", false], ["b", true]]]]);
    expect([next.all, next.fit, next.rest]).toEqual([2, 2, []]);
  });

  it("keeps a card added on the page itself", () => {
    expect(withPlaced(read, { taken: ["c"], parked: [] }, new Set(["c"])).fit).toBe(3);
  });
});
