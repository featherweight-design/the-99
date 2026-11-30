// Adds the asks the trade picker's Accepted and Asked chips draw (friend trades addendum-agreed) on top of the trade sheet
// fixture (scripts/seed-trade-sheet-fixture.mts), which must run first on the same scratch branch. Through the real writers
// except one row, each with a card the picker shows on Rin's trade sheet:
//   ACCEPTED_PART  the reader's wishlisted card of Rin's, raised to three spares (the one direct row), the reader asks for
//                  one and Rin says Yes: Rin's spares draws ✓ Accepted beside the wanted chip, Add still live (C1, C3, C5).
//   ASKED_OPEN     another of Rin's spares the reader asks for, unanswered: Rin's spares draws ● Asked (C6).
//   VEE_PUBLIC_ID  Vee, with no live trade and no wishlist, gets one spare on the reader's wishlist (VEE_WANTED, a direct
//                  row): Vee's Wanted call-out draws only its you-want row, so Trade sits on that row (C7).
// SCRATCH BRANCH ONLY: it names its target and refuses anything else. Reseed the sheet fixture before a rerun.
//   AGREED_FIXTURE_DATABASE_URL=postgres://... AGREED_FIXTURE_BRANCH=br-... AGREED_FIXTURE_USER=user_... \
//     pnpm tsx scripts/seed-trade-agreed-asked-fixture.mts
import "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const target = process.env.AGREED_FIXTURE_DATABASE_URL;
const named = process.env.AGREED_FIXTURE_BRANCH;
const viewer = process.env.AGREED_FIXTURE_USER;
if (!target || !named || !viewer) throw new Error("set AGREED_FIXTURE_DATABASE_URL, AGREED_FIXTURE_BRANCH and AGREED_FIXTURE_USER");
process.env.DATABASE_URL = target;
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: where } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (where[0]?.b !== named) throw new Error(`database reports ${where[0]?.b}, not ${named}`);
assertScratchBranch(where[0]?.b, "seed-trade-agreed-asked-fixture");
const { askForSpare, answerSpareRequest } = await import("../src/lib/social/spare-requests");
const env = {} as NodeJS.ProcessEnv;

const { rows: rinRows } = await db.execute<{ user_id: string; public_id: string }>(sql`
  select user_id, public_id from social_profiles where user_id like 'sheet-fixture-rin-%' order by user_id desc limit 1`);
const rin = rinRows[0] ? { id: rinRows[0].user_id, publicId: rinRows[0].public_id } : null;
if (!rin) throw new Error("no Rin from the trade sheet fixture: run it first");
const nameOf = async (oracleId: string) =>
  (await db.execute<{ name: string }>(sql`select name from cards where oracle_id = ${oracleId}::uuid`)).rows[0].name;
const out = (k: string, v: string) => console.log(`${k}=${v}`);

// Rin's spares in no open trade: the reader's wishlisted one first.
const { rows: rinFree } = await db.execute<{ oracle_id: string; wanted: boolean }>(sql`
  select ci.oracle_id, exists (select 1 from wishlist_items w where w.user_id = ${viewer} and w.oracle_id = ci.oracle_id) as wanted
  from collection_items ci where ci.user_id = ${rin.id}
    and not exists (select 1 from trade_cards tc join trades t on t.id = tc.trade_id
      where tc.oracle_id = ci.oracle_id and t.status in ('open', 'accepted'))
  group by ci.oracle_id order by wanted desc, ci.oracle_id`);
if (rinFree.length < 2 || !rinFree[0].wanted) throw new Error(`Rin has ${rinFree.length} spares in no trade, wishlisted first: ${rinFree[0]?.wanted}`);

// Three spare copies, so one agreed leaves two free.
await db.execute(sql`update collection_items set quantity = quantity + 3
  where ctid = (select ctid from collection_items where user_id = ${rin.id} and oracle_id = ${rinFree[0].oracle_id}::uuid limit 1)`);
const part = await askForSpare(viewer, rin.publicId, rinFree[0].oracle_id, env, new Date(), { copies: 1 });
if (!part.ok) throw new Error(`the reader's ask refused: ${part.reason}`);
if (!(await answerSpareRequest(rin.id, part.id, "yes", env)).ok) throw new Error("Rin's Yes refused");
out("ACCEPTED_PART", await nameOf(rinFree[0].oracle_id));

const open = await askForSpare(viewer, rin.publicId, rinFree[1].oracle_id, env);
if (!open.ok) throw new Error(`the reader's second ask refused: ${open.reason}`);
out("ASKED_OPEN", await nameOf(rinFree[1].oracle_id));
const { rows: veeRows } = await db.execute<{ user_id: string; public_id: string }>(sql`
  select user_id, public_id from social_profiles where user_id like 'sheet-fixture-vee-%' order by user_id desc limit 1`);
if (!veeRows[0]) throw new Error("no Vee from the trade sheet fixture: run it first");
const { rows: veeCard } = await db.execute<{ oracle_id: string }>(sql`
  select oracle_id from collection_items where user_id = ${veeRows[0].user_id} order by oracle_id limit 1`);
await db.execute(sql`insert into wishlist_items (user_id, oracle_id, quantity) values (${viewer}, ${veeCard[0].oracle_id}::uuid, 1)
  on conflict do nothing`);
out("VEE_PUBLIC_ID", veeRows[0].public_id);
out("VEE_WANTED", await nameOf(veeCard[0].oracle_id));
console.log("seeded the agreed and asked fixture");
process.exit(0);
