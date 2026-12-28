import { describe, expect, it } from "vitest";

import { capOf, cardsToAsk, FULL_CAP_USD, FULL_RUN_ID, planCopy, spentUsd, waveOf, WEEKLY_CAP_USD, worstUsd, type SourceRow } from "./read-plan";
import { picksOf, READ_MAX_TOKENS, READ_PROMPT_VERSION } from "./read-prompt";

const RATES = { in: 1, out: 5 };

describe("capOf", () => {
  it("caps the full read and one ISO week, and knows no other run", () => {
    expect(capOf(FULL_RUN_ID)).toBe(FULL_CAP_USD);
    expect(capOf("standins-weekly-2027-W01")).toBe(WEEKLY_CAP_USD);
    // A new name must never be a new budget.
    for (const id of ["", "standins-full-2", "standins-weekly-2027-01", "judged-2026-12-28"]) expect(capOf(id)).toBeNull();
  });
});

describe("waveOf", () => {
  it("sends, in order, what fits in the budget left at each request's worst case", () => {
    const requests = [{ worst: 3 }, { worst: 3 }, { worst: 3 }];
    expect(waveOf(requests, 6)).toHaveLength(2);
    expect(waveOf(requests, 2)).toEqual([]);
    expect(waveOf(requests, -1)).toEqual([]);
  });
  it("books a full reply and a token for every two characters", () => {
    expect(worstUsd(2_000_000, RATES)).toBeCloseTo(1 + (READ_MAX_TOKENS * RATES.out) / 1e6);
  });
});

describe("spentUsd", () => {
  const row = (over: object) => ({
    runId: FULL_RUN_ID, status: "collected", promptVersion: READ_PROMPT_VERSION, askedCards: 1,
    inTokens: 1_000_000, outTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0, ...over,
  });
  it("counts this run alone, a billed failure included, and an expired request at its reserve", () => {
    const rows = [row({}), row({ status: "failed" }), row({ status: "expired", inTokens: null, outTokens: null }), row({ runId: "standins-weekly-2027-W01" }), row({ promptVersion: "s0" })];
    // A new prompt is not a new budget.
    expect(spentUsd(rows, FULL_RUN_ID, RATES, 0.5)).toBeCloseTo(3.5);
  });
});

describe("cardsToAsk", () => {
  const cards = [{ oracleId: "a" }, { oracleId: "b" }];
  const ask = (stored: [string, string][], asked: Parameters<typeof cardsToAsk>[3] = []) =>
    cardsToAsk(cards, new Map(stored), (c) => `hash-${c.oracleId}`, asked).map((c) => c.oracleId);
  it("skips a card already read, and reads one again when its text moved", () => {
    expect(ask([["a", "hash-a"]])).toEqual(["b"]);
    expect(ask([["a", "old"]])).toEqual(["a", "b"]);
  });
  it("never asks a card whose request is out, and gives a failed one a single second try", () => {
    const failed = { oracleId: "a", open: false, failed: true };
    expect(ask([], [{ oracleId: "a", open: true, failed: false }])).toEqual(["b"]);
    expect(ask([], [failed])).toEqual(["a", "b"]);
    expect(ask([], [failed, failed])).toEqual(["b"]);
  });
});

describe("planCopy", () => {
  it("installs only the lists that describe the target's own card text", () => {
    const row = (oracleId: string): SourceRow => ({ oracleId, picks: [], model: "m", promptVersion: READ_PROMPT_VERSION, inputHash: `hash-${oracleId}`, readAt: new Date(0) });
    const plan = planCopy([row("a"), row("b"), row("c")], new Map([["a", "hash-a"], ["b", "other"]]));
    expect(plan.install.map((r) => r.oracleId)).toEqual(["a"]);
    expect(plan.mismatched).toBe(2);
  });
});

describe("picksOf", () => {
  it("turns the reply's numbers into cards in its order, and drops a number it made up or gave twice", () => {
    const keep = [{ card: 2, fit: "close" as const }, { card: 9, fit: "close" as const }, { card: 2, fit: "fair" as const }, { card: 1, fit: "fair" as const }, { card: 0, fit: "fair" as const }];
    expect(picksOf(keep, ["x", "y"])).toEqual([{ id: "y", fit: "close" }, { id: "x", fit: "fair" }]);
  });
});
