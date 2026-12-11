import { describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

vi.mock("../../db", () => ({ db: {} }));

import { effectivePrintings, markTokenOwned, unmarkTokenOwned } from "./hand";

const U = "user_1";
const T1 = "11111111-1111-4111-8111-111111111111";
const dialect = new PgDialect();

/** A runner that answers the first read with `total` and records every statement's SQL text and params. */
function runner(total: number) {
  const log: { sql: string; params: unknown[] }[] = [];
  return {
    log,
    execute: async (q: SQL) => {
      const built = dialect.sqlToQuery(q);
      log.push({ sql: built.sql.replace(/\s+/g, " "), params: built.params });
      return { rows: log.length === 1 ? [{ total }] : [] };
    },
  } as never;
}

describe("markTokenOwned", () => {
  it("writes a hand count of 1 for an unheld token, never an ownership row or the read marker", async () => {
    const r = runner(0);
    await markTokenOwned(U, T1, r);
    const writes = (r as unknown as { log: { sql: string }[] }).log.slice(1);
    expect(writes).toHaveLength(1);
    expect(writes[0].sql).toContain("insert into token_hand_counts");
    expect(writes[0].sql).not.toContain("token_ownership");
    expect(writes[0].sql).not.toContain("token_reads");
  });

  it("leaves a token that is already effectively held alone, whatever source holds it", async () => {
    const r = runner(3);
    await markTokenOwned(U, T1, r);
    expect((r as unknown as { log: unknown[] }).log).toHaveLength(1);
  });
});

describe("unmarkTokenOwned", () => {
  it("sets the hand total and every held printing's hand count to 0 and deletes nothing", async () => {
    const r = runner(2);
    await unmarkTokenOwned(U, T1, r);
    const log = (r as unknown as { log: { sql: string }[] }).log;
    const text = log.map((l) => l.sql).join("\n");
    expect(text).toContain("insert into token_hand_counts");
    expect(text).toContain("insert into token_hand_printings");
    // T6: both finishes and the unnamed foil go to 0 with the total.
    expect(text).toContain("foil_quantity");
    expect(text).not.toMatch(/delete from/i);
    expect(text).not.toContain("update token_ownership");
    // The read marker is written only when an ownership row held the token (a precon add no upload has read).
    expect(text).toMatch(/insert into token_reads \(user_id\) select \$\d+ where exists \(select 1 from token_ownership/);
  });

  it("writes nothing for a token no layer holds, so a stale unmark never masks a later upload", async () => {
    const r = runner(0);
    await unmarkTokenOwned(U, T1, r);
    expect((r as unknown as { log: unknown[] }).log).toHaveLength(1);
  });
});

describe("effectivePrintings", () => {
  it("takes the hand row over the holdings sum, qualifies every correlated column, and keeps only counts above 0", async () => {
    const r = runner(0);
    await effectivePrintings(r, U, { tokenIds: [T1] });
    const q = (r as unknown as { log: { sql: string }[] }).log[0].sql;
    // One row per finish: a hand row of the finish wins; only nonfoil falls back to the holdings sum (a foil copy is never inferred).
    expect(q).toContain("cross join (values ('nonfoil'), ('foil')) as f(finish)");
    expect(q).toContain("hp.token_printing_id = tp.scryfall_id and hp.finish = f.finish");
    expect(q).toContain("coalesce(hp.quantity, case when f.finish = 'nonfoil' then h.total end) > 0");
    // A hand zero on the token hides its printings, and the holdings sum is scoped before it groups.
    expect(q).toContain("hc.token_oracle_id = tp.token_oracle_id and hc.quantity = 0");
    expect(q).toContain("token_printing_id in (select tp.scryfall_id from token_printings tp where");
  });
});
