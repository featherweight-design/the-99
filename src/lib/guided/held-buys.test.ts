import { beforeEach, describe, expect, it, vi } from "vitest";

// Held copies L3: which of a finished run's buys another deck holds, read live for the Ready line.

const fx = vi.hoisted(() => ({
  seen: new Map<string, { owned: number; free: number; claims: { id: string; name: string; mature: boolean }[] }>(),
  throws: false,
  asked: [] as string[][],
}));

vi.mock("../decks/availability-query", () => ({
  loadAvailability: vi.fn(async (_u: string, opts: { oracleIds: string[]; excludeDeckId: string }) => {
    fx.asked.push(opts.oracleIds);
    if (fx.throws) throw new Error("read failed");
    return fx.seen;
  }),
}));

const deckRows = vi.hoisted(() => ({ rows: [] as { oracleId: string }[], throws: false }));
vi.mock("../../db", () => ({
  db: { select: () => ({ from: () => ({ innerJoin: () => ({ where: () => (deckRows.throws ? Promise.reject(new Error("read failed")) : Promise.resolve(deckRows.rows)) }) }) }) },
}));

import { heldBuysOf, heldBuysOfDeck } from "./held-buys";

const held = (deck: string, name: string) => ({ owned: 1, free: -1, claims: [{ id: deck, name, mature: true }] });

beforeEach(() => {
  fx.seen = new Map();
  fx.throws = false;
  fx.asked = [];
});

describe("heldBuysOf", () => {
  it("counts the buys another deck holds and names each deck once", async () => {
    fx.seen.set("a", held("d1", "Elves"));
    fx.seen.set("b", held("d1", "Elves"));
    fx.seen.set("c", { owned: 0, free: 0, claims: [] });
    fx.seen.set("d", { owned: 2, free: 1, claims: [] });
    const pairs = ["a", "b", "c", "d"].map((addId) => ({ addId, addCents: 300 }));
    expect(await heldBuysOf("u", "deck", pairs)).toEqual({ count: 2, decks: ["Elves"] });
  });

  it("names every deck when the held buys sit in several", async () => {
    fx.seen.set("a", held("d1", "Elves"));
    fx.seen.set("b", held("d2", "Tatyova Lands"));
    const r = await heldBuysOf("u", "deck", [{ addId: "a", addCents: 100 }, { addId: "b", addCents: 100 }]);
    expect(r).toEqual({ count: 2, decks: ["Elves", "Tatyova Lands"] });
  });

  it("reads only priced adds (a spare copy costs $0), and nothing at all with none", async () => {
    expect(await heldBuysOf("u", "deck", [{ addId: "a", addCents: 0 }])).toBeNull();
    expect(fx.asked).toEqual([]);
  });

  it("answers null, drawing no line, when no buy is held or the read fails", async () => {
    fx.seen.set("a", { owned: 0, free: 0, claims: [] });
    expect(await heldBuysOf("u", "deck", [{ addId: "a", addCents: 100 }])).toBeNull();
    fx.throws = true;
    expect(await heldBuysOf("u", "deck", [{ addId: "a", addCents: 100 }])).toBeNull();
  });
});

describe("heldBuysOfDeck (guided build v2: a draft run's whole deck)", () => {
  beforeEach(() => { deckRows.rows = []; deckRows.throws = false; });

  it("asks about every card of the deck and names the holding decks", async () => {
    deckRows.rows = [{ oracleId: "a" }, { oracleId: "b" }];
    fx.seen = new Map([["a", held("d2", "Elves")]]);
    expect(await heldBuysOfDeck("u", "d1")).toEqual({ count: 1, decks: ["Elves"] });
    expect(fx.asked).toEqual([["a", "b"]]);
  });

  it("reads a card this deck already covers (free 0, another deck also listing it) as no buy", async () => {
    deckRows.rows = [{ oracleId: "a" }];
    fx.seen = new Map([["a", { owned: 2, free: 0, claims: [{ id: "d2", name: "Elves", mature: true }] }]]);
    expect(await heldBuysOfDeck("u", "d1")).toBeNull();
  });

  it("answers null for an empty deck, or when the deck read fails", async () => {
    expect(await heldBuysOfDeck("u", "d1")).toBeNull();
    deckRows.throws = true;
    expect(await heldBuysOfDeck("u", "d1")).toBeNull();
  });
});
