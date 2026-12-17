import { describe, expect, it } from "vitest";

import type { FillCandidate } from "../decks/fill";
import { allGates, bracketGate, budgetGate, permitsOf, type ComboEdge, type GateFacts } from "./fill-gate";

const card = (oracleId: string, owned = false): FillCandidate => ({
  oracleId, name: oracleId, typeLine: "Artifact", oracleText: null, keywords: [], manaCost: "{2}",
  owned, layout: "normal", ownedQuantity: owned ? 1 : 0, inclusionPct: 50,
});

describe("budgetGate: a running cap", () => {
  const prices: Record<string, number | null> = { a: 300, b: 300, c: 500, never: null };
  const gate = () => budgetGate({ remainingCents: 700, buys: (c) => !c.owned, priceOf: (id) => prices[id] ?? null });

  it("takes buys in order while they fit, and refuses the one that would break the cap", () => {
    const g = gate();
    expect(g.admits(card("a"))).toBe(true); g.place(card("a"));
    expect(g.admits(card("c"))).toBe(false);
    expect(g.admits(card("b"))).toBe(true); g.place(card("b"));
    expect(g.admits(card("b"))).toBe(false);
  });

  it("never charges for what the player owns", () => {
    const g = gate();
    g.place(card("c", true));
    expect(g.admits(card("c"))).toBe(true);
  });

  it("leaves out a card never stocked, which it cannot price", () => {
    expect(gate().admits(card("never"))).toBe(false);
    expect(gate().admits(card("never", true))).toBe(true);
  });
});

const facts = (over: Partial<GateFacts> & { flags?: Record<string, Partial<{ gameChanger: boolean; fastMana: boolean; massLandDenial: boolean; extraTurn: boolean }>>; combos?: Record<string, ComboEdge[]> } = {}): GateFacts => ({
  flagsOf: (id) => ({ gameChanger: false, fastMana: false, massLandDenial: false, extraTurn: false, ...over.flags?.[id] }),
  combosOf: (id) => over.combos?.[id] ?? [],
  searches: over.searches ?? (() => false),
  reaches: over.reaches ?? (() => false),
});
const edge = (variantId: string, partner: string, extra: Partial<ComboEdge> = {}): ComboEdge =>
  ({ variantId, partner, loop: false, partnerMustBeCommander: false, ...extra });

describe("bracketGate", () => {
  // Dec 14, 2026: High-Power has limits of its own (6 Game Changers, 3 fast mana, no mass land denial); only Unlimited has none.
  it("is absent at 5, which states no limits, and present at 4", () => {
    expect(bracketGate({ bracket: 5, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: facts() })).toBeNull();
    expect(bracketGate({ bracket: 4, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: facts() })).not.toBeNull();
  });

  it("at 4 refuses a seventh Game Changer and a fourth fast mana card", () => {
    const gcs = ["g1", "g2", "g3", "g4", "g5", "g6", "g7"];
    const fast = ["f1", "f2", "f3", "f4"];
    const f = facts({ flags: Object.fromEntries([
      ...gcs.map((id) => [id, { gameChanger: true }]),
      ...fast.map((id) => [id, { gameChanger: true, fastMana: true }]),
    ]) });
    const g = bracketGate({ bracket: 4, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    for (const id of gcs.slice(0, 6)) { expect(g.admits(card(id))).toBe(true); g.place(card(id)); }
    expect(g.admits(card("g7"))).toBe(false);
    const h = bracketGate({ bracket: 4, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    for (const id of fast.slice(0, 3)) { expect(h.admits(card(id))).toBe(true); h.place(card(id)); }
    expect(h.admits(card("f4"))).toBe(false);
  });

  it("refuses any Game Changer at 2, and a fourth at 3", () => {
    const f = facts({ flags: { g1: { gameChanger: true }, g2: { gameChanger: true }, g3: { gameChanger: true }, g4: { gameChanger: true } } });
    expect(bracketGate({ bracket: 2, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!.admits(card("g1"))).toBe(false);
    const g = bracketGate({ bracket: 3, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    for (const id of ["g1", "g2", "g3"]) { expect(g.admits(card(id))).toBe(true); g.place(card(id)); }
    expect(g.admits(card("g4"))).toBe(false);
  });

  it("counts the build-around card and the commander against the limits", () => {
    const f = facts({ flags: { cmd: { gameChanger: true }, g1: { gameChanger: true }, g2: { gameChanger: true }, g3: { gameChanger: true } } });
    const g = bracketGate({ bracket: 3, commanderIds: ["cmd"], fixedIds: ["cmd", "g1"], facts: f })!;
    expect(g.admits(card("g2"))).toBe(true); g.place(card("g2"));
    expect(g.admits(card("g3"))).toBe(false);
  });

  it("judges a combo's pieces TOGETHER: each alone is admitted, the pair is not at 2 or 3", () => {
    const f = facts({ combos: { a: [edge("v", "b")], b: [edge("v", "a")] } });
    const g = bracketGate({ bracket: 2, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    expect(g.admits(card("a"))).toBe(true);
    expect(g.admits(card("b"))).toBe(true);
    expect(g.admitsAll!([card("a"), card("b")])).toBe(false);
    // Dec 14, 2026: Clash allows no two-card combos either; High-Power does.
    const g3 = bracketGate({ bracket: 3, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    expect(g3.admitsAll!([card("a"), card("b")])).toBe(false);
    const g4 = bracketGate({ bracket: 4, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    expect(g4.admitsAll!([card("a"), card("b")])).toBe(true);
  });

  it("at 1 and 2 refuses the second half of a combo, never the first", () => {
    const f = facts({ combos: { a: [edge("v", "b")], b: [edge("v", "a")] } });
    const g = bracketGate({ bracket: 2, commanderIds: ["cmd"], fixedIds: ["cmd"], facts: f })!;
    expect(g.admits(card("a"))).toBe(true); g.place(card("a"));
    expect(g.admits(card("b"))).toBe(false);
  });

  it("counts a combo with the commander, and ignores one whose partner must command but does not", () => {
    const f = facts({ combos: { a: [edge("v", "cmd")], b: [edge("w", "x", { partnerMustBeCommander: true })] } });
    const g = bracketGate({ bracket: 2, commanderIds: ["cmd"], fixedIds: ["cmd", "x"], facts: f })!;
    expect(g.admits(card("a"))).toBe(false);
    expect(g.admits(card("b"))).toBe(true);
  });

  it("fills around a fixed pair already above the answer, and raises it no further", () => {
    // The commander and the build-around card are a two-card combo: the fixed cards alone permit
    // no lower than 4. Held to 2, every card would be refused and the fill would come back short.
    const gcs = ["g1", "g2", "g3", "g4", "g5", "g6", "g7"];
    const f = facts({
      combos: { a: [edge("v", "cmd")], cmd: [edge("v", "a")] },
      flags: Object.fromEntries(gcs.map((id) => [id, { gameChanger: true }])),
    });
    const g = bracketGate({ bracket: 2, commanderIds: ["cmd"], fixedIds: ["cmd", "a"], facts: f })!;
    expect(g.admits(card("forest"))).toBe(true);
    for (const id of gcs.slice(0, 6)) { expect(g.admits(card(id))).toBe(true); g.place(card(id)); }
    // A seventh Game Changer would move the deck past High-Power, so it is still refused.
    expect(g.admits(card("g7"))).toBe(false);
  });

  it("at 3 refuses a combo and a turn loop alike, and at 4 places both", () => {
    const f = facts({ combos: { b: [edge("v", "a")], d: [edge("w", "c", { loop: true })] } });
    const g = bracketGate({ bracket: 3, commanderIds: ["cmd"], fixedIds: ["cmd", "a", "c"], facts: f })!;
    expect(g.admits(card("b"))).toBe(false);
    expect(g.admits(card("d"))).toBe(false);
    const g4 = bracketGate({ bracket: 4, commanderIds: ["cmd"], fixedIds: ["cmd", "a", "c"], facts: f })!;
    expect(g4.admits(card("b"))).toBe(true);
    expect(g4.admits(card("d"))).toBe(true);
  });

  // Dec 14, 2026: what a tutor reaches no longer moves a bracket (the 3-vs-4 lean retired). The piece is refused; a tutor is not.
  it("at 3 admits a tutor whatever it reaches, and refuses the combo piece itself", () => {
    const f = facts({
      combos: { b: [edge("v", "a")] },
      searches: (id) => id.startsWith("tutor"),
      reaches: () => true,
    });
    const g = bracketGate({ bracket: 3, commanderIds: ["cmd"], fixedIds: ["cmd", "a"], facts: f })!;
    expect(g.admits(card("tutor-any"))).toBe(true);
    expect(g.admits(card("b"))).toBe(false);
  });

  it("at 3 refuses the piece that completes a combo the placed tutors already reach", () => {
    const f = facts({ combos: { b: [edge("v", "a")] }, searches: (id) => id === "tutor", reaches: () => true });
    const g = bracketGate({ bracket: 3, commanderIds: ["cmd"], fixedIds: ["cmd", "a"], facts: f })!;
    g.place(card("tutor"));
    expect(g.admits(card("b"))).toBe(false);
  });
});

describe("allGates", () => {
  it("admits only what every gate admits, and tells each one", () => {
    const told: string[] = [];
    const g = allGates([
      { admits: () => true, place: (c) => told.push(`a:${c.oracleId}`) },
      null,
      { admits: (c) => c.oracleId !== "no", place: (c) => told.push(`b:${c.oracleId}`) },
    ])!;
    expect(g.admits(card("no"))).toBe(false);
    g.place(card("yes"));
    expect(told).toEqual(["a:yes", "b:yes"]);
    expect(allGates([null])).toBeUndefined();
  });
});

describe("permitsOf", () => {
  it("finds a one-way edge to a commander whichever order the list is in", () => {
    // `loadComboEdges` stores no edge back to a piece that must be the commander. Both pieces sit
    // in the command zone: a two-card combo, so High-Power or Unlimited.
    const f = facts({ combos: { a: [edge("v", "b", { partnerMustBeCommander: true })] } });
    expect(permitsOf(["a", "b"], ["a", "b"], f)).toEqual([4, 5]);
    expect(permitsOf(["a", "b"], ["b", "a"], f)).toEqual([4, 5]);
  });
});
