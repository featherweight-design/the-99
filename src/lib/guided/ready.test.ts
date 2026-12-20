import { describe, expect, it, vi } from "vitest";

// The module reads the database; these cover its pure parts.
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: async () => new Map() }));

import type { FillPassSummary } from "../decks/fill-passes";
import { builtParts, copiesToBuy, planCards } from "./ready";

/** Every copy of a listed card is a buy. */
const buys = (ids: string[]) => (id: string, quantity: number) => (ids.includes(id) ? quantity : 0);

const pass = (id: string, over: Partial<FillPassSummary>): FillPassSummary => ({
  id, kind: "top_off", ordinal: 1, number: 1, openSlots: 0, createdAt: new Date(0), live: 0, kept: 0, removed: 0, liveCards: [], ...over,
});

describe("copiesToBuy", () => {
  it("buys none of a card this deck already covers, the shortfall of one it is short on, and every copy of an unowned one", () => {
    expect(copiesToBuy({ owned: 1, free: 0 }, 1)).toBe(0);
    expect(copiesToBuy({ owned: 12, free: 2 }, 10)).toBe(0);
    expect(copiesToBuy({ owned: 1, free: -1 }, 1)).toBe(1);
    expect(copiesToBuy({ owned: 4, free: -8 }, 12)).toBe(8);
    expect(copiesToBuy({ owned: 0, free: 0 }, 3)).toBe(3);
    expect(copiesToBuy(undefined, 1)).toBe(1);
  });
});

describe("builtParts (guided polish T2)", () => {
  it("counts each source's cards still in the deck and its buys, in the bar's order, with open slots last", () => {
    const parts = builtParts([
      pass("g", { kind: "guided", live: 2, liveCards: [{ oracleId: "x", quantity: 1 }, { oracleId: "y", quantity: 1 }] }),
      pass("s", { kind: "seed", origin: "create", live: 3, kept: 1, liveCards: [{ oracleId: "a", quantity: 3 }] }),
      pass("b", { origin: "create", live: 1, liveCards: [{ oracleId: "b", quantity: 1 }] }),
      pass("mine", { origin: "player", live: 1, liveCards: [{ oracleId: "m", quantity: 1 }] }),
    ], buys(["x", "b"]), 96, 99);
    expect(parts).toEqual([
      { kind: "foundation", n: 4, buy: 0 },
      { kind: "best", n: 1, buy: 1 },
      { kind: "guided", n: 2, buy: 1 },
      { kind: "open", n: 3, buy: 0 },
    ]);
  });

  it("still counts a buy the player has kept, since keeping retires the auto flag, not the purchase", () => {
    const parts = builtParts([
      pass("g", { kind: "guided", live: 1, kept: 1, liveCards: [{ oracleId: "x", quantity: 1 }], keptCards: [{ oracleId: "y", quantity: 1 }] }),
    ], buys(["x", "y"]), 99, 99);
    expect(parts).toEqual([{ kind: "guided", n: 2, buy: 2 }]);
  });

  it("counts only the copies of a stack past what is free to this deck", () => {
    const parts = builtParts([pass("s", { kind: "seed", live: 12, liveCards: [{ oracleId: "forest", quantity: 12 }] })], (_id, q) => Math.max(0, q - 4), 99, 99);
    expect(parts).toEqual([{ kind: "foundation", n: 12, buy: 8 }]);
  });

  it("leaves out a source with no cards and a full deck's open part", () => {
    expect(builtParts([pass("s", { kind: "seed", live: 99, liveCards: [] }), pass("b", { origin: "create" })], buys([]), 99, 99))
      .toEqual([{ kind: "foundation", n: 99, buy: 0 }]);
  });
});

describe("planCards (guided polish B5)", () => {
  const deck = [
    { oracleId: "1", name: "Llanowar Elves", imageUri: "l.jpg" },
    { oracleId: "2", name: "Delver of Secrets // Insectile Aberration", imageUri: "d.jpg" },
  ];
  it("resolves marks that name deck cards, by whole name or front face, and leaves the rest", () => {
    expect(planCards(["Cast [[Llanowar Elves]] and [[Delver of Secrets]].", "Then [[Not In Deck]].", "x"], deck)).toEqual({
      "llanowar elves": { oracleId: "1", name: "Llanowar Elves", imageUri: "l.jpg" },
      "delver of secrets": { oracleId: "2", name: "Delver of Secrets // Insectile Aberration", imageUri: "d.jpg" },
    });
  });
});
