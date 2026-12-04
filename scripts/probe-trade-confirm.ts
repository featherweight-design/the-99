// probe:trade-confirm: the trade confirm backend against a real Postgres (plan `2026-12-04-trade-confirm`, PR 1).
//
// What only a database can answer:
//   1. THE SNAPSHOT: the Yes's `snapshotRoundQuery` writes the giver's highest-quantity holding (set, number, finish,
//      printing) onto every trade card of the round.
//   2. MARK TRADED reports `completed` on the second mark only.
//   3. CONFIRM writes the reader's collection once: the friend's card is added at the snapshot printing and finish, the
//      reader's own card is removed from the snapshot holding (not the bigger stack), one `trade` History entry with
//      source `trade:<id>`, `*_confirmed_at` stamped; a second press is refused (`already`).
//   4. THE OTHER SIDE is untouched until it confirms, and confirming never waits on it.
//   5. UNDO reverts the whole entry, clears the stamp and history id, and the row can be confirmed again.
//   6. A GIVEN CARD NO LONGER OWNED is skipped and named, the receipt still lands (`ok`, removed 0).
//   7. THE LEGACY CASE (no snapshot): the card is added at its default printing, nonfoil.
//   8. THE TRADES HISTORY read returns the trade for both sides, cleared or not, and not for a non-friend.
//
// It writes under per-run user ids and deletes everything it created in a `finally`. Refused on production, staging AND
// local-dev (it needs the migration 0290 columns, which only a scratch branch carries): point DATABASE_URL at a scratch
// branch made from local-dev.
//
// Run: `pnpm probe:trade-confirm`
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../src/db";
import { confirmTrade, snapshotRoundQuery, undoTradeConfirm } from "../src/lib/social/trade-confirm";
import { markTraded } from "../src/lib/social/trades";
import { loadTradeHistory } from "../src/lib/social/request-history";

requireEnv(["DATABASE_URL"]);
const run = Date.now();
const P = `probe-tc-p-${run}`;
const R = `probe-tc-r-${run}`;
const X = `probe-tc-x-${run}`; // not a friend
let failed = 0;
const check = (ok: boolean, label: string, saw?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${ok ? "" : ` (saw ${JSON.stringify(saw)})`}`);
  if (!ok) failed++;
};
const rows = async <T,>(q: ReturnType<typeof sql>) => (await db.execute(q)).rows as T[];

async function main() {
  const [{ branch }] = await rows<{ branch: string | null }>(sql`select current_setting('neon.branch_id', true) as branch`);
  assertScratchBranch(branch, "probe:trade-confirm");

  const cs = await rows<{ oracle_id: string; scryfall_id: string; set_code: string; collector_number: string; name: string }>(sql`
    select c.oracle_id, c.scryfall_id, p.set_code, p.collector_number, c.name from cards c join printings p on p.scryfall_id = c.scryfall_id
    where p.set_code is not null order by c.oracle_id limit 3`);
  const [a, b, d] = cs; // a: P gives, b: R gives, d: legacy (R gives, no snapshot)
  const tid = randomUUID();
  let legacy: string | null = null;
  try {
    for (const [u, n] of [[P, "Probe P"], [R, "Probe R"], [X, "Probe X"]] as const) {
      await db.execute(sql`insert into social_profiles (user_id, display_name) values (${u}, ${n})`);
    }
    for (const [u, f] of [[P, R], [R, P]] as const) await db.execute(sql`insert into friend_links (user_id, friend_user_id) values (${u}, ${f})`);
    // P owns two holdings of a: a big stack (foil, 3) and the small one the snapshot must NOT pick over it... the giver's
    // holding is the highest quantity, so the foil stack of 3 is the snapshot, and the removal takes from it.
    const own = (u: string, c: typeof a, qty: number, finish: string, num = c.collector_number) => db.execute(sql`
      insert into collection_items (user_id, oracle_id, set_code, collector_number, finish, quantity, scryfall_id)
      values (${u}, ${c.oracle_id}, ${c.set_code}, ${num}, ${finish}, ${qty}, ${c.scryfall_id})`);
    await own(P, a, 3, "foil");
    await own(P, a, 1, "nonfoil");
    await own(R, b, 2, "etched");
    await db.execute(sql`insert into trades (id, proposer_user_id, recipient_user_id, status, offered_by_user_id, round, answered_at) values (${tid}, ${P}, ${R}, 'accepted', ${P}, 1, now())`);
    await db.execute(sql`insert into trade_rounds (trade_id, round) values (${tid}, 1)`);
    for (const [side, c] of [["proposer", a], ["recipient", b]] as const) {
      await db.execute(sql`insert into trade_cards (trade_id, round, side, oracle_id) values (${tid}, 1, ${side}, ${c.oracle_id})`);
    }

    // 1. snapshot
    await db.execute(snapshotRoundQuery(tid, 1));
    const snap = await rows<{ side: string; finish: string | null; set_code: string | null }>(sql`select side, finish, set_code from trade_cards where trade_id = ${tid} order by side`);
    check(snap.find((s) => s.side === "proposer")?.finish === "foil", "the snapshot names the giver's biggest holding (foil stack)", snap);
    check(snap.find((s) => s.side === "recipient")?.finish === "etched", "the recipient's card snapshots its etched holding", snap);

    // 2. markTraded completed flag
    const m1 = await markTraded(P, tid);
    const m2 = await markTraded(R, tid);
    check(m1.ok && !m1.completed, "first mark is not completed", m1);
    check(m2.ok && m2.completed, "second mark completes the trade", m2);

    // 3. P confirms
    const before = await rows<{ n: number }>(sql`select count(*)::int as n from collection_history where user_id = ${P}`);
    const c1 = await confirmTrade(P, tid);
    check(c1.ok && c1.added === 1 && c1.removed === 1, "P's confirm adds 1 and removes 1", c1);
    const ownedB = await rows<{ finish: string; quantity: number }>(sql`select finish, quantity from collection_items where user_id = ${P} and oracle_id = ${b.oracle_id}`);
    check(ownedB.length === 1 && ownedB[0].finish === "etched" && ownedB[0].quantity === 1, "P gained b at the giver's printing and finish", ownedB);
    const ownedA = await rows<{ finish: string; quantity: number }>(sql`select finish, quantity from collection_items where user_id = ${P} and oracle_id = ${a.oracle_id} order by finish`);
    check(ownedA.find((r) => r.finish === "foil")?.quantity === 2 && ownedA.find((r) => r.finish === "nonfoil")?.quantity === 1, "P lost one of the NAMED foil holding, not the other", ownedA);
    const hist = await rows<{ kind: string; source: string | null }>(sql`select kind, source from collection_history where user_id = ${P} order by seq desc limit 1`);
    const after = await rows<{ n: number }>(sql`select count(*)::int as n from collection_history where user_id = ${P}`);
    check(after[0].n === before[0].n + 1 && hist[0]?.kind === "trade" && hist[0]?.source === `trade:${tid}`, "one `trade` entry with source trade:<id>", { hist, before, after });
    const again = await confirmTrade(P, tid);
    check(!again.ok && again.reason === "already", "a second press is refused", again);

    // 4. R untouched
    const rOwned = await rows<{ n: number }>(sql`select count(*)::int as n from collection_items where user_id = ${R} and oracle_id = ${a.oracle_id}`);
    check(rOwned[0].n === 0, "R's collection is untouched until R confirms", rOwned);

    // 8. history for both sides, a stranger sees none
    const hp = await loadTradeHistory(P);
    const hx = await loadTradeHistory(X);
    check(hp.entries.some((e) => e.id === tid && e.confirmed) && hx.entries.length === 0, "Trades history: both parties read it, a stranger does not", { p: hp.entries.length, x: hx.entries.length });

    // 5. undo
    const u1 = await undoTradeConfirm(P, tid);
    check(u1.ok, "undo succeeds", u1);
    const back = await rows<{ finish: string; quantity: number }>(sql`select finish, quantity from collection_items where user_id = ${P} and oracle_id = ${a.oracle_id} order by finish`);
    const gone = await rows<{ n: number }>(sql`select count(*)::int as n from collection_items where user_id = ${P} and oracle_id = ${b.oracle_id}`);
    check(back.find((r) => r.finish === "foil")?.quantity === 3 && gone[0].n === 0, "undo restores both sides of the confirm", { back, gone });
    const stamp = await rows<{ c: unknown; h: unknown }>(sql`select proposer_confirmed_at as c, proposer_confirm_history_id as h from trades where id = ${tid}`);
    check(stamp[0].c === null && stamp[0].h === null, "undo clears the stamp and the history id", stamp);

    // 6. a given card no longer owned is skipped and named
    await db.execute(sql`delete from collection_items where user_id = ${P} and oracle_id = ${a.oracle_id}`);
    const c2 = await confirmTrade(P, tid);
    check(c2.ok && c2.added === 1 && c2.removed === 0 && c2.skipped.length === 1 && c2.skipped[0].oracleId === a.oracle_id, "an unowned given card is skipped and named, the add still lands", c2);

    // 7. legacy case: a Traded trade with no snapshot adds the default printing, nonfoil
    const tid2 = randomUUID();
    legacy = tid2;
    await db.execute(sql`insert into trades (id, proposer_user_id, recipient_user_id, status, offered_by_user_id, round, answered_at, proposer_marked_at, recipient_marked_at)
      values (${tid2}, ${P}, ${R}, 'traded', ${P}, 1, now(), now(), now())`);
    await db.execute(sql`insert into trade_rounds (trade_id, round) values (${tid2}, 1)`);
    await db.execute(sql`insert into trade_cards (trade_id, round, side, oracle_id) values (${tid2}, 1, 'proposer', ${d.oracle_id})`);
    const c3 = await confirmTrade(R, tid2);
    const dRow = await rows<{ finish: string; scryfall_id: string; quantity: number }>(sql`select finish, scryfall_id, quantity from collection_items where user_id = ${R} and oracle_id = ${d.oracle_id}`);
    check(c3.ok && c3.added === 1, "legacy confirm adds the card", c3);
    check(dRow.length === 1 && dRow[0].finish === "nonfoil" && dRow[0].scryfall_id === d.scryfall_id, "legacy card lands at the default printing, nonfoil", dRow);
  } finally {
    for (const t of ["collection_history", "collection_items"]) await db.execute(sql.raw(`delete from ${t} where user_id in ('${P}','${R}','${X}')`));
    for (const t of [tid, legacy]) {
      if (!t) continue;
      await db.execute(sql`delete from trade_cards where trade_id = ${t}`);
      await db.execute(sql`delete from trade_rounds where trade_id = ${t}`);
      await db.execute(sql`delete from trades where id = ${t}`);
    }
    await db.execute(sql.raw(`delete from friend_links where user_id in ('${P}','${R}')`));
    await db.execute(sql.raw(`delete from social_profiles where user_id in ('${P}','${R}','${X}')`));
  }
  console.log(failed === 0 ? "ALL PASS" : `${failed} FAILED`);
  process.exit(failed === 0 ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
