// The Spares sheet's deck line read: the reader's own decks only, in the house order, and a failed read draws no line.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  select: vi.fn(),
  rows: vi.fn(),
  capture: vi.fn(),
  orderBy: vi.fn(),
  where: vi.fn(),
}));
vi.mock("../../db", () => ({ db: { select: m.select } }));
vi.mock("./availability-query", () => ({ loadDeckBuyRows: m.rows }));
vi.mock("../sentry/capture", () => ({ captureServerError: m.capture }));

import { loadDeckNeedNames } from "./deck-need";

beforeEach(() => {
  vi.resetAllMocks();
  m.orderBy.mockResolvedValue([{ id: "d1", name: "Alpha", commander: null, partner: null }]);
  m.where.mockReturnValue({ orderBy: m.orderBy });
  m.select.mockReturnValue({ from: () => ({ where: m.where }) });
});

describe("loadDeckNeedNames", () => {
  it("names the reader's decks that need each card, reading the reader's own rows", async () => {
    m.rows.mockResolvedValue([{ deckId: "d1", oracleId: "a", quantity: 1 }]);
    expect(await loadDeckNeedNames("v")).toEqual({ a: ["Alpha"] });
    expect(m.rows).toHaveBeenCalledWith("v");
    expect(m.where).toHaveBeenCalledTimes(1);
    // Ordered by lower(name) then id, so the line reads in the house order.
    expect(m.orderBy.mock.calls[0]).toHaveLength(2);
  });

  it("is {} when a read fails, reported under the deck-need tag", async () => {
    const error = new Error("connection reset");
    m.rows.mockRejectedValue(error);
    expect(await loadDeckNeedNames("v")).toEqual({});
    expect(m.capture).toHaveBeenCalledWith("deck-need", error);
  });
});
