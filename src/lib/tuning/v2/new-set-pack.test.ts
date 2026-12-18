import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../decks/new-in", () => ({
  loadNewIn: vi.fn(), loadRecentSet: vi.fn(), loadSetCandidates: vi.fn(), loadCandidateRows: vi.fn(),
}));

import { readNewSetPack, requestNamesSet } from "./new-set-pack";

const SET = { code: "fxt", name: "Fixture Set", lastDay: "2027-01-12" };
const row = (oracleId: string) => ({ oracleId, name: `Card ${oracleId}`, typeLine: "Creature", text: "Flying" });

function reads(over: Partial<Parameters<typeof readNewSetPack>[1]> = {}) {
  return {
    loadNewIn: vi.fn(async () => ({ set: SET, oracleIds: ["a", "b"] })),
    loadRecentSet: vi.fn(async () => SET),
    loadSetCandidates: vi.fn(async () => [row("x"), row("y")]),
    loadCandidateRows: vi.fn(async (ids: readonly string[]) => ids.map(row)),
    ...over,
  };
}
const args = (request: string) => ({ commanderIds: ["cmd"], inDeck: new Set<string>(), request, today: "2026-12-18" });

describe("requestNamesSet", () => {
  it("finds the set's name case-blind, a tag reading as its card's name", () => {
    expect(requestNamesSet("Consider the new Fixture Set cards: [[aaaaaaaa-0000-0000-0000-000000000000|Card A]].", "Fixture Set")).toBe(true);
    expect(requestNamesSet("anything from fixture set?", "Fixture Set")).toBe(true);
    expect(requestNamesSet("More removal.", "Fixture Set")).toBe(false);
    expect(requestNamesSet("[[aaaaaaaa-0000-0000-0000-000000000000|Fixture Set Dragon]]", "Fixture Set")).toBe(true);
    expect(requestNamesSet("anything", "  ")).toBe(false);
  });
});

describe("readNewSetPack", () => {
  it("reads nothing for an empty request or one that names no set", async () => {
    const r = reads();
    expect(await readNewSetPack(args("  "), r)).toBeNull();
    expect(r.loadNewIn).not.toHaveBeenCalled();
    expect(await readNewSetPack(args("More removal."), r)).toBeNull();
    expect(r.loadCandidateRows).not.toHaveBeenCalled();
    expect(r.loadSetCandidates).not.toHaveBeenCalled();
  });

  it("carries the deck's fits, in their order, when the request names their set", async () => {
    const r = reads();
    expect(await readNewSetPack(args("Consider the new Fixture Set cards"), r)).toEqual({ name: "Fixture Set", cards: [row("a"), row("b")] });
    expect(r.loadSetCandidates).not.toHaveBeenCalled();
  });

  it("carries the set's own cards for a deck with no fits (the set chip)", async () => {
    const r = reads({ loadNewIn: vi.fn(async () => null) });
    expect(await readNewSetPack(args("Look through the new Fixture Set cards for any that suit this deck."), r))
      .toEqual({ name: "Fixture Set", cards: [row("x"), row("y")] });
    expect(r.loadSetCandidates).toHaveBeenCalledWith("fxt", ["cmd"], expect.any(Set));
  });

  it("keeps only owned cards on an owned-only run, and nothing when none is owned", async () => {
    const owned = vi.fn(async () => new Set(["b"]));
    expect(await readNewSetPack({ ...args("Fixture Set"), owned }, reads())).toEqual({ name: "Fixture Set", cards: [row("b")] });
    expect(await readNewSetPack({ ...args("Fixture Set"), owned: async () => new Set<string>() }, reads())).toBeNull();
  });
});

// The run is too wide to drive here (run.test.ts stubs the pack), so its source is read: the pack is set from the request,
// owned-only keeps owned cards, and a failed read is reported and leaves the run as it was.
describe("the v2 run's use of it", () => {
  const src = readFileSync(join(__dirname, "run.ts"), "utf8");
  it("sets pack.newSet from the request, soft-failing", () => {
    expect(src).toMatch(/pack\.newSet = await readNewSetPack\(\{[\s\S]*?request,[\s\S]*?owned: limits\.ownedOnly \?[\s\S]*?\}\)\.catch\(/);
    expect(src).toContain('captureServerError("tuning.v2.new-set", err)');
  });
});
