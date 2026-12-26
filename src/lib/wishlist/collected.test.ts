// The collected sweep's statement, by the SQL it sends: both sides of the wishlist, each by its own held test.
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));
const { restoreCollectedIn, sweepCollectedIn } = await import("./collected");

const dialect = new PgDialect();

async function statements(): Promise<string[]> {
  const queries: SQL[] = [];
  await sweepCollectedIn({ execute: (async (q: SQL) => { queries.push(q); return { rows: [] }; }) as never }, "user_1");
  return queries.map((q) => dialect.sqlToQuery(q).sql.replace(/\s+/g, " "));
}
const sent = async () => (await statements()).at(-1)!;

describe("sweepCollectedIn", () => {
  it("takes the wishlist sync's per-player lock before it deletes anything", async () => {
    const [lock, sweep] = await statements();
    expect(lock).toBe("select pg_advisory_xact_lock(hashtext('wishlist-sync'), hashtext($1))");
    expect(sweep).toContain("delete from wishlist_items");
  });

  it("deletes a hand line by its printing and a synced line by any printing", async () => {
    const q = await sent();
    expect(q).toContain("delete from wishlist_items w where w.user_id = $1 and w.quantity <= ( select coalesce(sum(ci.quantity), 0)::int from collection_items ci where ci.user_id = w.user_id and ci.oracle_id = w.oracle_id and (w.scryfall_id::uuid is null");
    expect(q).toContain("delete from wishlist_synced s where s.user_id = $2 and s.quantity <= ( select coalesce(sum(ci.quantity), 0)::int from collection_items ci where ci.user_id = s.user_id and ci.oracle_id = s.oracle_id and (null::uuid is null");
  });

  it("records a card once, at the larger want, and no synced receipt while its hand line stands", async () => {
    const q = await sent();
    expect(q).toContain("select $4, g.oracle_id, max(g.quantity) from gone g group by g.oracle_id");
    expect(q).toContain("where not exists ( select 1 from wishlist_items sw where sw.user_id = $3 and sw.oracle_id = gs.oracle_id and not exists (select 1 from gone_hand gh2 where gh2.oracle_id = gs.oracle_id)");
  });
});

describe("restoreCollectedIn", () => {
  const CARD = "11111111-1111-4111-8111-111111111111";
  const DECK_CARD = "22222222-2222-4222-8222-222222222222";
  const run = async (collected: Parameters<typeof restoreCollectedIn>[2]) => {
    const queries: SQL[] = [];
    await restoreCollectedIn({ execute: (async (q: SQL) => { queries.push(q); return { rows: [] }; }) as never }, "user_1", collected);
    return queries.map((q) => { const r = dialect.sqlToQuery(q); return { sql: r.sql.replace(/\s+/g, " "), params: r.params }; });
  };

  it("clears the cards' notices and puts back only the hand lines, never over one that stands", async () => {
    const line = { user_id: "someone_else", oracle_id: CARD, quantity: 2 };
    const [lock, notices, lines] = await run([{ oracleId: CARD, line }, { oracleId: DECK_CARD, line: null }]);
    expect(lock.sql).toContain("pg_advisory_xact_lock");
    expect(notices.sql).toContain("delete from wishlist_collected");
    expect(notices.params).toEqual(["user_1", [CARD, DECK_CARD]]);
    expect(lines.sql).toContain("on conflict (user_id, oracle_id) do nothing");
    // The reverting player owns the lines, whatever the kept JSON says.
    expect(lines.sql).toContain("select $1, l.oracle_id");
    expect(lines.params).toEqual(["user_1", JSON.stringify([line])]);
  });

  it("writes no line when only a deck's line left, and nothing at all for an entry that collected none", async () => {
    expect(await run([{ oracleId: DECK_CARD, line: null }])).toHaveLength(2);
    expect(await run([])).toHaveLength(0);
  });
});
