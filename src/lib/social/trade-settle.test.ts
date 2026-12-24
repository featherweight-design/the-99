import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { followTradeRevert, revertedTradeQuery, unsettleQuery } from "./trade-settle";

const V = "user_v";
const ENTRY = "00000000-0000-4000-8000-000000000001";
const FIRST = "00000000-0000-4000-8000-000000000002";
const REVERT = "00000000-0000-4000-8000-000000000003";
const TRADE = "00000000-0000-4000-8000-000000000004";
const flat = (q: SQL) => { const r = new PgDialect().sqlToQuery(q); return { sql: r.sql.replace(/\s+/g, " "), params: r.params }; };

/** The writes one revert makes, given what the chain read answers. */
async function writes(chain: { trade_id: string; depth: number; ids: string[] }[]) {
  const ran: ReturnType<typeof flat>[] = [];
  await followTradeRevert({ execute: async (q: SQL) => { ran.push(flat(q)); return { rows: ran.length === 1 ? chain : [] }; } } as never, V, { id: REVERT, entryId: ENTRY });
  return ran.slice(1);
}

describe("a revert in Collection history and the trade it came from", () => {
  it("writes nothing for an entry no trade wrote", async () => {
    expect(await writes([])).toEqual([]);
  });

  it("takes the confirm back when the trade's own entry is reverted, so Update collection comes back", async () => {
    const [w, ...rest] = await writes([{ trade_id: TRADE, depth: 0, ids: [ENTRY] }]);
    expect(rest).toEqual([]);
    expect(w.sql).toContain("proposer_confirmed_at = case when (utr.proposer_user_id = ");
    expect(w.params).toContainEqual([ENTRY]);
  });

  it("stands the trade on the new entry when that revert is reverted, and only while the side is unconfirmed", async () => {
    const [w, ...rest] = await writes([{ trade_id: TRADE, depth: 1, ids: [ENTRY, FIRST] }]);
    expect(rest).toEqual([]);
    expect(w.sql).toMatch(/str\.proposer_marked_at is not null and str\.proposer_confirmed_at is null/);
    // The reader's own unfinished claim gives way to the new entry; the friend's side keeps its own.
    expect(w.sql).toMatch(/coalesce\(case when str\.recipient_user_id = \$\d+ then null else str\.recipient_confirm_history_id end, case when str\.recipient_user_id = \$\d+ then \$\d+::uuid end\)/);
    expect(w.params).toContain(TRADE);
    expect(w.params).toContain(REVERT);
  });

  it("takes it back again on the third press, matching any entry of the chain", async () => {
    const [w] = await writes([{ trade_id: TRADE, depth: 2, ids: [ENTRY, REVERT, FIRST] }]);
    expect(w.params).toContainEqual([ENTRY, REVERT, FIRST]);
  });
});

describe("SQL shapes", () => {
  it("unsettles only the viewer's own side, where its confirm stands on one of the entries", () => {
    const { sql } = flat(unsettleQuery(V, [ENTRY]));
    expect(sql).toMatch(/where \(utr\.proposer_user_id = \$\d+ and utr\.proposer_confirm_history_id = any\(\$\d+::uuid\[\]\)\) or \(utr\.recipient_user_id = \$\d+ and utr\.recipient_confirm_history_id = any\(\$\d+::uuid\[\]\)\)$/);
  });

  it("walks the viewer's own entries back to the first one, and answers only for a trade's", () => {
    const { sql } = flat(revertedTradeQuery(V, ENTRY));
    expect(sql).toMatch(/where rch\.id = \$1::uuid and rch\.user_id = \$2 union all/);
    expect(sql).toMatch(/join chain on nch\.id = chain\.reverts_id where nch\.user_id = \$3\)/);
    expect(sql).toContain("where chain.reverts_id is null and chain.source like 'trade:%'");
  });
});
