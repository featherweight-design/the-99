import { describe, expect, it, vi } from "vitest";

vi.mock("../../../db", () => ({ db: {} }));

import { rolesOf } from "./ready-read";

describe("rolesOf", () => {
  it("groups the drafted spells by role with their reasons, marks kept and bought cards, and leaves lands to their own tile", () => {
    const draft = [
      { oracleId: "sol", quantity: 1, land: false, role: "ramp", reason: "Fast mana.", buy: true },
      { oracleId: "mine", quantity: 1, land: false, role: "ramp", reason: null },
      { oracleId: "odd", quantity: 1, land: false, role: null, reason: null },
      { oracleId: "forest", quantity: 30, land: true, role: "land", reason: null },
      { oracleId: "gone", quantity: 1, land: false, role: "draw", reason: null },
    ];
    const names = new Map([["sol", "Sol Ring"], ["mine", "Arcane Signet"], ["odd", "Odd Card"], ["forest", "Forest"]]);
    expect(rolesOf(draft, names, new Set(["mine"]))).toEqual([
      { role: "ramp", cards: [{ name: "Sol Ring", reason: "Fast mana.", kept: false, buy: true }, { name: "Arcane Signet", reason: null, kept: true, buy: false }] },
      { role: "utility", cards: [{ name: "Odd Card", reason: null, kept: false, buy: false }] },
    ]);
  });
});
