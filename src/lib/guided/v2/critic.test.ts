import { describe, expect, it } from "vitest";

import { applyCritic, buildCriticPrompt, criticNumbering, takeCritic } from "./critic";
import type { DraftPoolCard } from "./pool";
import { checkDraft } from "./validate";

const card = (i: number, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: `o${i}`, name: `Card ${i}`, manaCost: null, typeLine: "Creature", oracleText: null, cmc: 3, roles: [], inclusion: null,
  gameChanger: false, fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, inDeck: false, ...over,
});
const pool = [card(1), card(2), card(3), card(4, { roles: ["draw"] }), card(5, { gameChanger: true }), card(6, { gameChanger: true })];
const opts = { body: 99, bracket: 3 as const, mode: "cap" as const, budgetCents: null, landReserveCents: 0, chips: [] };

describe("critic", () => {
  const checked = checkDraft({ cards: [1, 2, 3].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [3], plan: null }, pool, opts);
  const numbered = criticNumbering(checked, pool);

  it("numbers the drafted cards first, then the pool left out", () => {
    expect(numbered.map((c) => c.oracleId)).toEqual(["o1", "o2", "o3", "o4", "o5", "o6"]);
    // A card past Budget's per-card cap is code's route alone: never offered to the critic.
    expect(criticNumbering(checked, [...pool, card(7, { overCap: true })]).map((c) => c.oracleId)).not.toContain("o7");
    expect(buildCriticPrompt({ commanders: [{ name: "C", typeLine: "Legendary Creature", oracleText: null }], strategy: "Elves", checked, numbered }).user)
      .toContain("3. Card 3 | Creature | drafted as engine | PROTECTED");
  });

  it("swaps in place, skips a protected card or a repeat, and the recheck holds the rules", () => {
    const { reply, applied } = applyCritic({ swaps: [{ out: 1, in: 4, reason: "draw" }, { out: 3, in: 5, reason: "no" }, { out: 2, in: 4, reason: "again" }] }, checked, numbered, pool, ["o3"]);
    expect(applied).toEqual([{ out: "Card 1", in: "Card 4", reason: "draw" }]);
    const again = checkDraft(reply, pool, opts);
    expect(again.picks.map((p) => p.oracleId)).toEqual(["o4", "o2", "o3"]);
    expect(again.picks.find((p) => p.oracleId === "o3")?.protected).toBe(true);
  });

  it("refuses a swap whose card would push a win condition out under the bracket, and keeps the next good one", () => {
    // Bracket 2 allows no Game Changer: o5 coming in would be dropped, so the swap is refused; the draw swap stands.
    const b2 = { ...opts, bracket: 2 as const };
    const base = checkDraft({ cards: [1, 2, 3].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [3], plan: null }, pool, b2);
    const view = criticNumbering(base, pool);
    const out = takeCritic({ swaps: [{ out: 1, in: view.findIndex((c) => c.oracleId === "o5") + 1, reason: "gc" }, { out: 2, in: view.findIndex((c) => c.oracleId === "o4") + 1, reason: "draw" }] }, base, view, pool, (r) => checkDraft(r, pool, b2));
    expect(out.applied.map((a) => a.reason)).toEqual(["draw"]);
    expect(out.checked.picks.map((p) => p.oracleId)).toEqual(["o1", "o4", "o3"]);
  });
});
