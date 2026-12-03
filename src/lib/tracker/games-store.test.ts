import { describe, expect, it, vi } from "vitest";

// Every refusal below happens before the database is touched, so the mock is only a tripwire.
vi.mock("../../db", () => ({ db: { transaction: () => { throw new Error("db touched"); } } }));

import { hideTrackerGame, saveTrackerGame, undoTrackerGame, unhideTrackerGame } from "./games-store";

const NOW = new Date("2026-12-03T12:00:00Z");
const ok = { startedMs: NOW.getTime() - 3_600_000, deckId: null, seatCount: 4, place: 2 };

describe("saveTrackerGame input", () => {
  it.each([
    ["a start in the future", { ...ok, startedMs: NOW.getTime() + 3_600_000 }],
    ["a start older than the keep", { ...ok, startedMs: NOW.getTime() - 8 * 86_400_000 }],
    ["a fractional start", { ...ok, startedMs: 1.5 }],
    ["one seat", { ...ok, seatCount: 1 }],
    ["nine seats", { ...ok, seatCount: 9 }],
    ["a place past the seats", { ...ok, place: 5 }],
    ["place zero", { ...ok, place: 0 }],
    ["a deck id that is not a uuid", { ...ok, deckId: "x" }],
  ])("refuses %s", async (_name, input) => {
    expect(await saveTrackerGame("u", input, NOW)).toBe("refused");
  });
});

describe("undoTrackerGame", () => {
  it("has nothing to undo for a start that is not a whole number", async () => {
    expect(await undoTrackerGame("u", "x")).toBe("undone");
  });
});

describe("hideTrackerGame", () => {
  it("hides and unhides nothing for a start that is not a whole number", async () => {
    expect(await hideTrackerGame("u", "x")).toBe(false);
    expect(await unhideTrackerGame("u", 1.5)).toBe(false);
  });
});

