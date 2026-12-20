import { describe, expect, it } from "vitest";

import { cutsToRestore } from "./cuts";
import { planDraftApply, type DraftCard, type StartRow } from "./draft";

const row = (oracleId: string, quantity = 1, auto = true): StartRow => ({ oracleId, quantity, auto });
const card = (oracleId: string, quantity = 1, land = false): DraftCard => ({ oracleId, quantity, land, role: null, reason: null });
const none = new Set<string>();

/** A fill of `n` auto singles plus a Forest stack, the body `n + forests` cards. */
const fill = (n: number, forests: number) => [...Array.from({ length: n }, (_, i) => row(`f${i}`)), row("forest", forests)];

describe("planDraftApply", () => {
  it("replaces the fill's untouched cards with the draft, and keeps the ones the draft also wants", () => {
    const start = fill(4, 6);
    const plan = planDraftApply({
      start, current: start, locked: none, kept: none, bodySize: 10,
      draft: [card("f0"), card("d1"), card("d2"), card("d3"), card("forest", 6, true)],
    });
    expect(plan.adds).toEqual([{ oracleId: "d1", quantity: 1 }, { oracleId: "d2", quantity: 1 }, { oracleId: "d3", quantity: 1 }]);
    expect(plan.cuts.map((c) => c.cutId)).toEqual(["f1", "f2", "f3"]);
    expect(plan.trimmed).toEqual([]);
    expect(plan.heldBack).toEqual([]);
  });

  it("re-places a basic stack the draft wants at another count, paired with itself", () => {
    const start = fill(2, 8);
    const plan = planDraftApply({ start, current: start, locked: none, kept: none, bodySize: 10, draft: [card("d1"), card("d2"), card("d3"), card("forest", 7, true)] });
    expect(plan.adds).toContainEqual({ oracleId: "forest", quantity: 7 });
    expect(plan.cuts).toContainEqual({ addId: "forest", cutId: "forest", quantity: 8, auto: true });
    expect(plan.adds.reduce((n, a) => n + a.quantity, 0)).toBe(10);
  });

  it("never cuts a card the player kept, locked, claimed, re-counted or added during the wait", () => {
    const start = [row("k"), row("l"), row("claimed"), row("stack", 3), row("mine", 1, false), row("free")];
    const current = [row("k"), row("l"), row("claimed", 1, false), row("stack", 2), row("mine", 1, false), row("free"), row("late", 1, false)];
    const plan = planDraftApply({
      start, current, locked: new Set(["l"]), kept: new Set(["k"]), bodySize: 10,
      draft: [card("d1"), card("d2"), card("d3"), card("d4")],
    });
    expect(plan.cuts.map((c) => c.cutId)).toEqual(["free"]);
    // Staying: k, l, claimed, stack x2, mine, late = 7 copies, so 3 of the 4 adds fit and the draft's last is trimmed.
    expect(plan.adds.map((a) => a.oracleId)).toEqual(["d1", "d2", "d3"]);
    expect(plan.trimmed).toEqual(["d4"]);
  });

  it("holds back a draft card the player removed during the wait", () => {
    const start = [row("a"), row("b")];
    const current = [row("a")];
    const plan = planDraftApply({ start, current, locked: none, kept: none, bodySize: 2, draft: [card("b"), card("x")] });
    expect(plan.heldBack).toEqual(["b"]);
    expect(plan.adds).toEqual([{ oracleId: "x", quantity: 1 }]);
    // The room b's removal left takes x, so the fill's a stays rather than leave a hole.
    expect(plan.cuts).toEqual([]);
  });

  it("leaves fill cards in place, never holes, when the draft is shorter than the room it frees", () => {
    const start = [...fill(6, 4)];
    const plan = planDraftApply({ start, current: start, locked: none, kept: none, bodySize: 10, draft: [card("d1"), card("d2"), card("forest", 3, true)] });
    // The draft names 5 copies (Forest re-counted 4 to 3); to stay at 10, f1 to f5 stay and only f0 and the old stack go.
    const kept = 10 - plan.adds.reduce((n, a) => n + a.quantity, 0);
    expect(kept).toBe(5);
    expect(plan.cuts.map((c) => c.cutId)).toEqual(["f0", "forest"]);
    expect(plan.cuts.find((c) => c.cutId === "forest")?.addId).toBe("forest");
  });

  it("trims nonland cards from the draft's end before lands, a stack by copies first", () => {
    const start = [row("mine", 3, false)];
    const plan = planDraftApply({
      start, current: start, locked: none, kept: none, bodySize: 6,
      draft: [card("s1"), card("s2"), card("island", 3, true)],
    });
    // Room 3: both spells go before any land does.
    expect(plan.trimmed).toEqual(["s2", "s1"]);
    expect(plan.adds).toEqual([{ oracleId: "island", quantity: 3 }]);
    const tight = planDraftApply({ start, current: start, locked: none, kept: none, bodySize: 4, draft: [card("island", 3, true)] });
    expect(tight.adds).toEqual([{ oracleId: "island", quantity: 1 }]);
    expect(tight.trimmed).toEqual([]);
  });

  it("changes nothing when no add fits, even with cards it would cut", () => {
    const start = fill(2, 0).filter((r) => r.quantity > 0);
    const current = [...start, row("late", 1, false)];
    const plan = planDraftApply({ start, current, locked: none, kept: none, bodySize: 1, draft: [card("d1")] });
    expect(plan).toEqual({ cuts: [], adds: [], trimmed: ["d1"], heldBack: [] });
  });

  it("reads a card drafted twice as one, and skips a zero count", () => {
    const plan = planDraftApply({ start: [], current: [], locked: none, kept: none, bodySize: 5, draft: [card("a"), card("a", 2), card("z", 0)] });
    expect(plan.adds).toEqual([{ oracleId: "a", quantity: 1 }]);
  });

  it("lets Undo of the whole pass put every cut back (back to the fill)", () => {
    const start = fill(5, 5);
    const plan = planDraftApply({ start, current: start, locked: none, kept: none, bodySize: 10, draft: [card("d1"), card("d2"), card("forest", 8, true)] });
    const gone = new Set(plan.adds.map((a) => a.oracleId));
    const restored = cutsToRestore(plan.cuts, gone, new Set(), 10, true);
    expect(restored.map((r) => r.oracleId).sort()).toEqual(start.map((r) => r.oracleId).sort());
    expect(restored.find((r) => r.oracleId === "forest")?.quantity).toBe(5);
  });
});
