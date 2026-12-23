import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

vi.mock("../../db", () => ({ db: {} }));

import { applyTokenLines, FoilOverflow, revertTokenRows } from "./edit";

const U = "user_1";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const dialect = new PgDialect();

type World = {
  totals?: Record<string, number>;
  /** The effective printings, per token, the player holds. */
  printings?: { tokenOracleId: string; tokenPrintingId: string; finish?: "nonfoil" | "foil"; quantity: number }[];
  /** Hand printing zeros. */
  zeros?: { tokenOracleId: string; tokenPrintingId: string }[];
  /** Today's hand rows, keyed `token|printing-or-empty`. */
  hand?: Record<string, number>;
  /** The unnamed foil copies, per token (the hand count's `foil_quantity`). */
  foils?: Record<string, number>;
};

/** A runner that answers each read from `world` and records every write's SQL text and params. */
function runner(world: World) {
  const writes: { sql: string; params: unknown[] }[] = [];
  const hand = { ...(world.hand ?? {}) };
  return {
    writes,
    hand,
    execute: async (q: SQL) => {
      const built = dialect.sqlToQuery(q);
      const text = built.sql.replace(/\s+/g, " ").trim();
      if (text.includes("unnest(")) return { rows: Object.entries(world.totals ?? {}).map(([id, total]) => ({ id, total })) };
      if (text.includes("cross join (values")) return { rows: (world.printings ?? []).map((p) => ({ finish: "nonfoil", ...p })) };
      if (text.includes("hp.quantity = 0")) return { rows: world.zeros ?? [] };
      if (text.startsWith("select hc.token_oracle_id as id, hc.foil_quantity")) return { rows: Object.entries(world.foils ?? {}).map(([id, foil]) => ({ id, foil })) };
      if (text.startsWith("select foil_quantity as quantity from token_hand_counts")) {
        const v = world.foils?.[String(built.params[1])];
        return { rows: v === undefined ? [] : [{ quantity: v }] };
      }
      if (text.startsWith("select quantity from token_hand_counts")) {
        const v = hand[`${built.params[1]}|`];
        return { rows: v === undefined ? [] : [{ quantity: v }] };
      }
      if (text.startsWith("select quantity from token_hand_printings")) {
        const key = Object.keys(hand).find((k) => k.endsWith(`|${built.params[1]}`));
        return { rows: key === undefined ? [] : [{ quantity: hand[key] }] };
      }
      writes.push({ sql: text, params: built.params });
      return { rows: [] };
    },
  };
}
const sqlOf = (r: ReturnType<typeof runner>) => r.writes.map((w) => w.sql).join("\n");

describe("applyTokenLines", () => {
  it("refuses a stale total and writes nothing", async () => {
    const r = runner({ totals: { [T1]: 3 } });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 1, expected: 2 }]);
    expect(out).toEqual({ rows: [], stale: [{ tokenOracleId: T1, current: 3 }] });
    expect(r.writes).toEqual([]);
  });

  it("sets a hand total over an upload's count and returns the hand layer's before and after", async () => {
    const r = runner({ totals: { [T1]: 3 } });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 5, expected: 3 }]);
    expect(out.rows).toEqual([{ tokenOracleId: T1, tokenPrintingId: null, before: null, after: 5 }]);
    expect(sqlOf(r)).toContain("insert into token_hand_counts");
  });

  it("writes nothing for a line that leaves the effective total as it is", async () => {
    const r = runner({ totals: { [T1]: 3 } });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 3, expected: 3 }]);
    expect(out).toEqual({ rows: [], stale: [] });
    expect(r.writes).toEqual([]);
  });

  it("adds to the effective total on an add", async () => {
    const r = runner({ totals: { [T1]: 2 } });
    const out = await applyTokenLines(r as never, U, "add", [{ tokenOracleId: T1, quantity: 3 }]);
    expect(out.rows).toEqual([{ tokenOracleId: T1, tokenPrintingId: null, before: null, after: 5 }]);
  });

  it("an add's named printing lands on top of the copies already held of it", async () => {
    const r = runner({ totals: { [T1]: 3 }, printings: [{ tokenOracleId: T1, tokenPrintingId: P1, quantity: 2 }] });
    const out = await applyTokenLines(r as never, U, "add", [{ tokenOracleId: T1, quantity: 3, printings: [{ tokenPrintingId: P1, quantity: 1 }, { tokenPrintingId: P2, quantity: 2 }] }]);
    expect(out.rows).toEqual([
      { tokenOracleId: T1, tokenPrintingId: null, before: null, after: 6 },
      { tokenOracleId: T1, tokenPrintingId: P1, before: null, after: 3 },
      { tokenOracleId: T1, tokenPrintingId: P2, before: null, after: 2 },
    ]);
  });

  it("a scanned add on an unmarked token keeps the zeros on its other printings, so the scanned one is drawn", async () => {
    const r = runner({ totals: { [T1]: 0 }, zeros: [{ tokenOracleId: T1, tokenPrintingId: P2 }], hand: { [`${T1}|`]: 0, [`${T1}|${P2}`]: 0 } });
    const out = await applyTokenLines(r as never, U, "add", [{ tokenOracleId: T1, quantity: 1, printings: [{ tokenPrintingId: P1, quantity: 1 }] }]);
    expect(out.rows).toEqual([
      { tokenOracleId: T1, tokenPrintingId: null, before: 0, after: 1 },
      { tokenOracleId: T1, tokenPrintingId: P1, before: null, after: 1 },
    ]);
    expect(sqlOf(r)).not.toContain("delete from");
  });

  it("an unmark zeroes the total and every printing held from any layer, and records the read marker", async () => {
    const r = runner({ totals: { [T1]: 2 }, printings: [{ tokenOracleId: T1, tokenPrintingId: P1, quantity: 2 }] });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 0, expected: 2 }]);
    expect(out.rows).toEqual([
      { tokenOracleId: T1, tokenPrintingId: null, before: null, after: 0 },
      { tokenOracleId: T1, tokenPrintingId: P1, before: null, after: 0 },
    ]);
    // A precon-only account with no read marker: the marker is written in the same transaction as the zero.
    expect(r.writes[0].sql).toMatch(/^insert into token_reads \(user_id\) select \$1 where exists \(select 1 from token_ownership/);
  });

  it("a re-mark from zero deletes the token's hand printing zeros", async () => {
    const r = runner({ totals: { [T1]: 0 }, zeros: [{ tokenOracleId: T1, tokenPrintingId: P1 }], hand: { [`${T1}|`]: 0, [`${T2}|${P1}`]: 0 } });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 1, expected: 0 }]);
    expect(out.rows).toContainEqual({ tokenOracleId: T1, tokenPrintingId: null, before: 0, after: 1 });
    expect(sqlOf(r)).toContain("delete from token_hand_printings");
  });

  it("a re-mark keeps the count the sheet names for a printing that carried a hand zero", async () => {
    const r = runner({ totals: { [T1]: 0 }, zeros: [{ tokenOracleId: T1, tokenPrintingId: P1 }], hand: { [`${T1}|`]: 0, [`${T2}|${P1}`]: 0 } });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 2, expected: 0, printings: [{ tokenPrintingId: P1, quantity: 2 }] }]);
    expect(out.rows.filter((x) => x.tokenPrintingId === P1).map((x) => x.after)).toEqual([2]);
  });

  it("a printing the sheet names after an unmark keeps the sheet's count (the last set wins)", async () => {
    const r = runner({ totals: { [T1]: 2 }, printings: [{ tokenOracleId: T1, tokenPrintingId: P1, quantity: 2 }] });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 0, expected: 2, printings: [{ tokenPrintingId: P2, quantity: 0 }] }]);
    expect(out.rows.filter((x) => x.tokenPrintingId === P2)).toHaveLength(1);
  });
});

describe("foil copies", () => {
  it("an unmark zeroes a foil printing row and the unnamed foil with the total (T6)", async () => {
    const r = runner({
      totals: { [T1]: 3 }, foils: { [T1]: 1 },
      printings: [{ tokenOracleId: T1, tokenPrintingId: P1, quantity: 1 }, { tokenOracleId: T1, tokenPrintingId: P1, finish: "foil", quantity: 1 }],
    });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 0, expected: 3 }]);
    expect(out.rows).toContainEqual({ tokenOracleId: T1, tokenPrintingId: P1, finish: "foil", before: null, after: 0 });
    expect(out.rows).toContainEqual({ tokenOracleId: T1, tokenPrintingId: null, finish: "foil", before: 1, after: 0 });
    expect(out.rows).toContainEqual({ tokenOracleId: T1, tokenPrintingId: P1, before: null, after: 0 });
  });

  it("a foil printing count is a row of its own finish, beside the nonfoil one", async () => {
    const r = runner({ totals: { [T1]: 2 } });
    const out = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 2, expected: 2, printings: [{ tokenPrintingId: P1, quantity: 1 }, { tokenPrintingId: P1, finish: "foil", quantity: 1 }] }]);
    expect(out.rows).toEqual([
      { tokenOracleId: T1, tokenPrintingId: P1, before: null, after: 1 },
      { tokenOracleId: T1, tokenPrintingId: P1, finish: "foil", before: null, after: 1 },
    ]);
  });

  it("refuses foil above what the total leaves after the named printings", async () => {
    const r = runner({ totals: { [T1]: 3 }, hand: { [`${T1}|`]: 3 }, printings: [{ tokenOracleId: T1, tokenPrintingId: P1, finish: "foil", quantity: 2 }] });
    await expect(applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 3, expected: 3, foil: 2 }])).rejects.toBeInstanceOf(FoilOverflow);
  });

  it("writes the unnamed foil within the room", async () => {
    const r = runner({ totals: { [T1]: 3 }, hand: { [`${T1}|`]: 3 }, foils: { [T1]: 0 } });
    const ok = await applyTokenLines(r as never, U, "edit", [{ tokenOracleId: T1, quantity: 3, expected: 3, foil: 2 }]);
    expect(ok.rows).toEqual([{ tokenOracleId: T1, tokenPrintingId: null, finish: "foil", before: 0, after: 2 }]);
  });

  it("an add's foil copies land on top of the stored unnamed foil", async () => {
    // The runner's totals are read before and after the count is written alike: 3 stands for the total after the add.
    const r = runner({ totals: { [T1]: 3 }, hand: { [`${T1}|`]: 3 }, foils: { [T1]: 1 } });
    const out = await applyTokenLines(r as never, U, "add", [{ tokenOracleId: T1, quantity: 2, foil: 1 }]);
    expect(out.rows).toContainEqual({ tokenOracleId: T1, tokenPrintingId: null, finish: "foil", before: 1, after: 2 });
  });

  it("an add's foil copies are added whole when a stale stored count leaves no room for both", async () => {
    // Stored 2 of a total of 3, and 2 more foil in the add: the add's 2 stay whole, the stored count gives up 1.
    const r = runner({ totals: { [T1]: 3 }, hand: { [`${T1}|`]: 3 }, foils: { [T1]: 2 } });
    const out = await applyTokenLines(r as never, U, "add", [{ tokenOracleId: T1, quantity: 2, foil: 2 }]);
    expect(out.rows).toContainEqual({ tokenOracleId: T1, tokenPrintingId: null, finish: "foil", before: 2, after: 3 });
  });

  it("an add with no foil keeps the stored unnamed foil", async () => {
    const r = runner({ totals: { [T1]: 3 }, hand: { [`${T1}|`]: 3 }, foils: { [T1]: 1 } });
    const out = await applyTokenLines(r as never, U, "add", [{ tokenOracleId: T1, quantity: 1 }]);
    expect(out.rows.some((row) => row.finish === "foil")).toBe(false);
  });

  it("a revert puts the foil row back to its before", async () => {
    const r = runner({ hand: { [`${T1}|`]: 3 }, foils: { [T1]: 0 } });
    const out = await revertTokenRows(r as never, U, [{ tokenOracleId: T1, tokenPrintingId: null, finish: "foil", before: 2, after: 0 }]);
    expect(out).toEqual([{ tokenOracleId: T1, tokenPrintingId: null, finish: "foil", before: 0, after: 2 }]);
  });
});

describe("revertTokenRows", () => {
  it("puts each row back to its before, null deleting the row, last change first", async () => {
    const r = runner({ hand: { [`${T1}|`]: 5 } });
    await revertTokenRows(r as never, U, [
      { tokenOracleId: T1, tokenPrintingId: null, before: null, after: 5 },
    ]);
    expect(sqlOf(r)).toContain("delete from token_hand_counts");
    const r2 = runner({ hand: { [`${T1}|`]: 0 } });
    await revertTokenRows(r2 as never, U, [{ tokenOracleId: T1, tokenPrintingId: null, before: 2, after: 0 }]);
    expect(r2.writes[0].params).toContain(2);
    expect(sqlOf(r2)).toContain("insert into token_hand_counts");
  });

  it("skips a row a later edit changed, so the revert leaves the player's newer count", async () => {
    const r = runner({ hand: { [`${T1}|`]: 5 } });
    await revertTokenRows(r as never, U, [{ tokenOracleId: T1, tokenPrintingId: null, before: 2, after: 3 }]);
    expect(r.writes).toEqual([]);
  });
});
