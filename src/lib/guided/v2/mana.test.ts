import { describe, expect, it } from "vitest";

import { planManaBase, type Basic } from "./mana";
import type { DraftPoolCard } from "./pool";

const BASICS: Basic[] = [
  { oracleId: "w", name: "Plains", color: "W" }, { oracleId: "u", name: "Island", color: "U" }, { oracleId: "c", name: "Wastes", color: "C" },
];
const land = (id: string, cents: number, inclusion: number | null): DraftPoolCard => ({
  oracleId: id, name: id, manaCost: null, typeLine: "Land", oracleText: null, cmc: 0, roles: ["land"], inclusion,
  gameChanger: false, fastMana: false, theme: false, land: true, source: cents ? "buy" : "spare", cents, keep: false, inDeck: false,
});

describe("planManaBase", () => {
  it("counts the drafted utility lands toward the nonbasic third", () => {
    const out = planManaBase({ landsToAdd: 30, draftedLands: 6, lands: Array.from({ length: 20 }, (_, i) => land(`l${i}`, 0, i)), costs: [], identity: ["W"], basics: BASICS, budgetLeftCents: null });
    expect(out.rows.filter((r) => r.oracleId.startsWith("l"))).toHaveLength(6);
  });

  it("fills the count: spare nonbasics first, a third at most, then basics by pips", () => {
    const out = planManaBase({
      landsToAdd: 9, draftedLands: 0, lands: [land("dear", 500, 90), land("free", 0, 10), land("mid", 100, 50), land("more", 100, 40)],
      costs: ["{W}{W}{U}", "{2}{W}"], identity: ["W", "U"], basics: BASICS, budgetLeftCents: null,
    });
    expect(out.rows.slice(0, 3).map((r) => r.oracleId)).toEqual(["free", "dear", "mid"]);
    expect(out.rows.reduce((n, r) => n + r.quantity, 0)).toBe(9);
    // Six basics at 3 white pips to 1 blue: 4.5 and 1.5, the tie on remainders going to the first colour by name.
    expect(out.rows.find((r) => r.oracleId === "w")?.quantity).toBe(4);
    expect(out.rows.find((r) => r.oracleId === "u")?.quantity).toBe(2);
  });

  it("buys only what the budget's remainder pays for, and a colourless deck takes Wastes", () => {
    const out = planManaBase({ landsToAdd: 6, draftedLands: 0, lands: [land("dear", 500, 90), land("cheap", 100, 10)], costs: [], identity: [], basics: BASICS, budgetLeftCents: 150 });
    expect(out.rows).toEqual([{ oracleId: "cheap", name: "cheap", quantity: 1, cents: 100 }, { oracleId: "c", name: "Wastes", quantity: 5, cents: 0 }]);
    expect(out.spentCents).toBe(100);
    const over = planManaBase({ landsToAdd: 6, draftedLands: 0, lands: [land("free", 0, 1)], costs: [], identity: ["W"], basics: BASICS, budgetLeftCents: -2000 });
    expect(over.rows[0].oracleId).toBe("free");
  });
  it("leaves a land the commander's index does not list to the draft, and puts a basic in its slot", () => {
    const out = planManaBase({ landsToAdd: 3, draftedLands: 0, lands: [land("offIndex", 0, null), land("indexed", 0, 5)], costs: [], identity: ["W"], basics: BASICS, budgetLeftCents: null });
    expect(out.rows.map((r) => r.oracleId)).toEqual(["indexed", "w"]);
  });
});
