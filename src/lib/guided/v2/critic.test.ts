import { describe, expect, it } from "vitest";

import { applyCritic, buildCriticPrompt, criticNumbering } from "./critic";
import type { DraftPoolCard } from "./pool";
import { checkDraft } from "./validate";

const card = (i: number, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: `o${i}`, name: `Card ${i}`, manaCost: null, typeLine: "Creature", oracleText: null, cmc: 3, roles: [], inclusion: null,
  gameChanger: false, fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, ...over,
});
const pool = [card(1), card(2), card(3), card(4, { roles: ["draw"] }), card(5, { gameChanger: true }), card(6, { gameChanger: true })];
const opts = { body: 99, bracket: 3 as const, mode: "cap" as const, budgetCents: null, landReserveCents: 0, chips: [] };

describe("critic", () => {
  const checked = checkDraft({ cards: [1, 2, 3].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [3], plan: null }, pool, opts);
  const numbered = criticNumbering(checked, pool);

  it("numbers the drafted cards first, then the pool left out", () => {
    expect(numbered.map((c) => c.oracleId)).toEqual(["o1", "o2", "o3", "o4", "o5", "o6"]);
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
});
