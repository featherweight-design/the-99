import { describe, expect, it } from "vitest";
import { resolveTokenRows, type TokenPrintingFacts } from "./export-read";

const TOK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const facts = (scryfallId: string, setCode: string, collectorNumber: string, imageUri: string | null = "u"): TokenPrintingFacts =>
  ({ scryfallId, tokenOracleId: TOK, setCode, collectorNumber, imageUri });
const names = new Map([[TOK, "Soldier"]]);
const printings = [facts(A, "tc21", "4"), facts(B, "tmh2", "9")];
const held = (total: number) => [{ tokenOracleId: TOK, total }];

describe("resolveTokenRows", () => {
  it("writes each held printing at its count, most copies first", () => {
    const { rows } = resolveTokenRows(held(5), names, printings, [
      { tokenOracleId: TOK, tokenPrintingId: A, finish: "nonfoil" as const, quantity: 2 },
      { tokenOracleId: TOK, tokenPrintingId: B, finish: "nonfoil" as const, quantity: 3 },
    ]);
    expect(rows.map((r) => [r.scryfallId, r.quantity]).sort()).toEqual([[A, 2], [B, 3]]);
    expect(rows.every((r) => r.type === "Token" && r.finish === "nonfoil" && r.condition === null)).toBe(true);
  });

  it("puts a total with no printing breakdown on one printing that has an id", () => {
    const { rows } = resolveTokenRows(held(7), names, printings, []);
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(7);
    expect(rows[0].scryfallId).toBeTruthy();
  });

  it("never writes more than the hand total, and adds the remainder when the total is higher", () => {
    const low = resolveTokenRows(held(1), names, printings, [{ tokenOracleId: TOK, tokenPrintingId: A, finish: "nonfoil" as const, quantity: 4 }]);
    expect(low.rows.reduce((n, r) => n + r.quantity, 0)).toBe(1);
    const high = resolveTokenRows(held(6), names, printings, [{ tokenOracleId: TOK, tokenPrintingId: A, finish: "nonfoil" as const, quantity: 4 }]);
    expect(high.rows.reduce((n, r) => n + r.quantity, 0)).toBe(6);
  });

  it("counts a token the catalog cannot name as skipped, not written", () => {
    const res = resolveTokenRows(held(2), new Map(), printings, []);
    expect(res).toEqual({ rows: [], skipped: 1 });
    expect(resolveTokenRows(held(2), names, [], []).skipped).toBe(1);
  });

  it("writes nothing for a token not in the held list (a hand zero is never held)", () => {
    expect(resolveTokenRows([], names, printings, [])).toEqual({ rows: [], skipped: 0 });
  });
});
