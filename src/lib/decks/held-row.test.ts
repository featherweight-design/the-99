import { describe, expect, it } from "vitest";

import type { DeckClaim } from "../cards/availability";
import { HELD_ROW_MIN, heldRow } from "./held-row";

// Held copies P1 (R2): which deck gets the to-do card's Pull these row, what it counts and what it asks to pull.

const AS_OF = new Date("2026-12-18T00:00:00Z");
const claim = (id: string, name: string, over: Partial<DeckClaim> = {}): DeckClaim => ({
  id, name, quantity: 1, mature: true, pending: false, commander: false, senior: true, ...over,
});
const card = (oracleId: string, claims: DeckClaim[], cents: number | null = 100) => ({
  oracleId,
  name: oracleId,
  quantity: 1,
  availability: { owned: 1, hard: claims.length + 1, soft: 0, free: -claims.length, claims },
  price: cents === null ? null : { cents, foilCents: null, etchedCents: null, asOf: AS_OF },
});
const elves = (id: string, over: Partial<DeckClaim> = {}, cents?: number | null) => card(id, [claim("elves", "Elves", over)], cents);
const brew = { version: null, adds: [] };

describe("heldRow", () => {
  it("draws nothing under the threshold", () => {
    expect(HELD_ROW_MIN).toBe(3);
    expect(heldRow([elves("a"), elves("b")], brew, AS_OF)).toBeNull();
  });

  it("names the deck holding 3 or more, with the price of buying them instead", () => {
    const r = heldRow([elves("a", {}, 150), elves("b", {}, 250), elves("c", {}, null)], brew, AS_OF);
    expect(r).toMatchObject({ deck: { id: "elves", name: "Elves" }, count: 3, pull: ["a", "b", "c"], buy: "$4.00", rest: 0 });
  });

  it("prices only the copies the deck is short, not the whole stack", () => {
    const stack = { ...elves("a", {}, 100), quantity: 5, availability: { ...elves("a").availability, owned: 3, free: -2 } };
    expect(heldRow([stack, elves("b"), elves("c")], brew, AS_OF)?.buy).toBe("$4.00");
  });

  it("counts a locked card or that deck's commander, but never asks to pull it", () => {
    const r = heldRow([elves("a"), elves("b", { locked: true }), elves("c", { commander: true })], brew, AS_OF);
    expect(r).toMatchObject({ count: 3, pull: ["a"] });
  });

  it("draws nothing when the deck could give up none of them", () => {
    expect(heldRow([elves("a", { locked: true }), elves("b", { locked: true }), elves("c", { locked: true })], brew, AS_OF)).toBeNull();
  });

  it("leaves out a card held by two decks, and keeps it on the spoken-for row, named when alone", () => {
    const both = card("x", [claim("elves", "Elves"), claim("tatyova", "Tatyova Lands")]);
    const r = heldRow([elves("a"), elves("b"), elves("c"), both], brew, AS_OF);
    expect(r).toMatchObject({ count: 3, rest: 1, restCard: { name: "x", deckCount: 2, ownedQty: 1 } });
  });

  it("gives the row to the deck holding the most, a tie to the dearer set", () => {
    const tatyova = (id: string) => card(id, [claim("tatyova", "Tatyova Lands")], 900);
    const r = heldRow([elves("a"), elves("b"), elves("c"), tatyova("d"), tatyova("e"), tatyova("f")], brew, AS_OF);
    expect(r?.deck.name).toBe("Tatyova Lands");
    expect(r?.rest).toBe(3);
    expect(r?.restCard).toBeNull();
  });

  it("on a committed deck, counts only cards the draft adds; with no draft read, draws nothing", () => {
    const cards = [elves("a"), elves("b"), elves("c")];
    const committed = (ids: string[]) => ({ version: { id: "v1" } as never, adds: ids.map((oracleId) => ({ oracleId })) as never });
    expect(heldRow(cards, committed(["a", "b"]), AS_OF)).toBeNull();
    expect(heldRow(cards, committed(["a", "b", "c"]), AS_OF)?.count).toBe(3);
    expect(heldRow(cards, null, AS_OF)).toBeNull();
  });

  it("leaves out a junior claim, which a pull could not take", () => {
    expect(heldRow([elves("a", { senior: false }), elves("b"), elves("c")], brew, AS_OF)).toBeNull();
  });
});
