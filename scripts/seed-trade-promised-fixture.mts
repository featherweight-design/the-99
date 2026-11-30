// Adds the Yes rows the trade picker's promised states draw (friend trades addendum-promised) on top of the trade sheet
// fixture (scripts/seed-trade-sheet-fixture.mts), which must run first on the same scratch branch. Through the real writers
// except one row, each with a card the picker shows on Rin's trade sheet:
//   PROMISED_YOURS  the reader's spare Tam asked for, answered Yes by the reader: Your spares draws it Promised, with a
//                   lock chip naming Tam and its popover's Your yes row (C1, C2, C4).
//   AGREED_THEIRS   Rin's spare the reader asked for, answered Yes by Rin: Rin's spares draws it Accepted (C5).
//   PROMISED_THEIRS Rin's spare Sol asked for, answered Yes by Rin: Rin's spares draws it Promised, naming no one (C1, C5).
//                   Sol and Rin are made friends for it; Sol's ask row is inserted directly, since Rin does not share
//                   spares with Sol and the ask path rightly refuses a card its asker cannot see.
// SCRATCH BRANCH ONLY: it names its target and refuses anything else. Reseed the sheet fixture before a rerun.
//   PROMISED_FIXTURE_DATABASE_URL=postgres://... PROMISED_FIXTURE_BRANCH=br-... PROMISED_FIXTURE_USER=user_... \
//     pnpm tsx scripts/seed-trade-promised-fixture.mts
import "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const target = process.env.PROMISED_FIXTURE_DATABASE_URL;
const named = process.env.PROMISED_FIXTURE_BRANCH;
const viewer = process.env.PROMISED_FIXTURE_USER;
if (!target || !named || !viewer) throw new Error("set PROMISED_FIXTURE_DATABASE_URL, PROMISED_FIXTURE_BRANCH and PROMISED_FIXTURE_USER");
process.env.DATABASE_URL = target;
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: where } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (where[0]?.b !== named) throw new Error(`database reports ${where[0]?.b}, not ${named}`);
assertScratchBranch(where[0]?.b, "seed-trade-promised-fixture");
const friends = await import("../src/lib/social/friends");
const { askForSpare, answerSpareRequest } = await import("../src/lib/social/spare-requests");
const env = {} as NodeJS.ProcessEnv;

const fixture = async (name: string) => {
  const { rows } = await db.execute<{ user_id: string; public_id: string }>(sql`
    select user_id, public_id from social_profiles where user_id like ${`sheet-fixture-${name}-%`} order by user_id desc limit 1`);
  if (!rows[0]) throw new Error(`no ${name} from the trade sheet fixture: run it first`);
  return { id: rows[0].user_id, publicId: rows[0].public_id };
};
const rin = await fixture("rin");
const sol = await fixture("sol");
const tam = await fixture("tam");
const nameOf = async (oracleId: string) =>
  (await db.execute<{ name: string }>(sql`select name from cards where oracle_id = ${oracleId}::uuid`)).rows[0].name;
const out = (k: string, v: string) => console.log(`${k}=${v}`);

// The reader answers Yes to Tam's open ask.
const { rows: tamAsk } = await db.execute<{ id: string; oracle_id: string }>(sql`
  select id, oracle_id from spare_requests where asker_user_id = ${tam.id} and holder_user_id = ${viewer} and status = 'open'
  order by created_at limit 1`);
if (!tamAsk[0]) throw new Error("Tam has no open ask of the reader's");
if (!(await answerSpareRequest(viewer, tamAsk[0].id, "yes", env)).ok) throw new Error("the reader's Yes refused");
out("PROMISED_YOURS", await nameOf(tamAsk[0].oracle_id));

// Rin's two spares in no open trade: the reader's wishlisted one, and one more.
const { rows: rinFree } = await db.execute<{ oracle_id: string; wanted: boolean }>(sql`
  select ci.oracle_id, exists (select 1 from wishlist_items w where w.user_id = ${viewer} and w.oracle_id = ci.oracle_id) as wanted
  from collection_items ci where ci.user_id = ${rin.id}
    and not exists (select 1 from trade_cards tc join trades t on t.id = tc.trade_id
      where tc.oracle_id = ci.oracle_id and t.status in ('open', 'accepted'))
  group by ci.oracle_id order by wanted desc, ci.oracle_id`);
if (rinFree.length < 2 || !rinFree[0].wanted) throw new Error(`Rin has ${rinFree.length} spares in no trade, wishlisted first: ${rinFree[0]?.wanted}`);

const asked = await askForSpare(viewer, rin.publicId, rinFree[0].oracle_id, env);
if (!asked.ok) throw new Error(`the reader's ask refused: ${asked.reason}`);
if (!(await answerSpareRequest(rin.id, asked.id, "yes", env)).ok) throw new Error("Rin's Yes refused");
out("AGREED_THEIRS", await nameOf(rinFree[0].oracle_id));

const invite = await friends.createInvite(rin.id);
if (!invite.ok) throw new Error("createInvite refused");
await friends.redeemInvite(sol.id, invite.token);
await db.execute(sql`insert into spare_requests (asker_user_id, holder_user_id, oracle_id, status, answered_at)
  values (${sol.id}, ${rin.id}, ${rinFree[1].oracle_id}::uuid, 'yes', now())`);
out("PROMISED_THEIRS", await nameOf(rinFree[1].oracle_id));
console.log("seeded the promised fixture");
process.exit(0);
