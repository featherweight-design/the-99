// Seeds the signed-in states `probe:routes` needs on a SCRATCH branch, for one viewer (the probe account):
//   - About acknowledged at the current version, so no route redirects to /about
//   - user-scope switch rows, on for the viewer only (an empty flag_overrides table leaves every feature switch off)
//   - one plan credit lot (a paid reader)
//   - one friend (through the app's own invite path) and two waiting friend requests
// Idempotent. Every row it adds carries a marker: ids and external ids prefixed `probe-fixture`, switch rows with
// `updated_by = 'probe-fixtures'`. `--clear` deletes only those; the About row is not restored (a scratch branch is
// deleted, not repaired). No Clerk writes: the viewer's Clerk user id is an argument, looked up by the caller.
//
// SCRATCH BRANCH ONLY: it names its target and refuses production, staging and local-dev (`assertScratchBranch`).
//   pnpm tsx scripts/seed-probe-fixtures.mts <scratch branch id> <viewer's Clerk user id> [--clear]
// How a lane uses it: docs/agents/signed-in-probe.md.
import { requireEnv } from "./lib/env.mjs";
requireEnv(["DATABASE_URL"]);
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const args = process.argv.slice(2);
const clear = args.includes("--clear");
const [named, viewer] = args.filter((a) => !a.startsWith("--"));
if (!named || !viewer) throw new Error("usage: seed-probe-fixtures.mts <scratch branch id> <viewer's Clerk user id> [--clear]");
const PREFIX = "probe-fixture";
if (viewer.startsWith(PREFIX)) throw new Error(`the viewer must be a real account, not a ${PREFIX} id`);

const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: branch } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (branch[0]?.b !== named) throw new Error(`database reports ${branch[0]?.b}, not ${named}`);
assertScratchBranch(branch[0]?.b, "seed-probe-fixtures");

const FRIEND = `${PREFIX}-friend`;
// Two waiting requests: a sheet runs once per width and a held Accept consumes one, so each width needs its own.
const REQUESTERS = [`${PREFIX}-requester`, `${PREFIX}-requester-2`];
const PLAN_LOT = `${PREFIX}-plan-lot`;
// FRIEND_LINKS_ENABLED was seeded too until its switch retired (2026-12-21; friend links are always on). `clearMarkers`
// still clears a row an older run left.
const SWITCHES = ["PAYMENTS_ENABLED"];
const MARKER = "probe-fixtures";

const { purgeAccount } = await import("../src/lib/account/purge");

async function clearMarkers() {
  await db.execute(sql`delete from flag_overrides where updated_by = ${MARKER} and user_id = ${viewer}`);
  await db.execute(sql`delete from credit_grants where user_id = ${viewer} and external_id = ${PLAN_LOT}`);
  for (const requester of REQUESTERS) {
    await db.execute(sql`delete from friend_requests where requester_user_id = ${requester} and owner_user_id = ${viewer}`);
  }
  for (const id of [FRIEND, ...REQUESTERS]) await purgeAccount(id);
}

await clearMarkers();
if (clear) {
  console.log("cleared probe-fixture rows");
  process.exit(0);
}

const { ABOUT_VERSION } = await import("../src/lib/copy/about");
await db.execute(sql`
  insert into user_prefs (user_id, about_version_seen) values (${viewer}, ${ABOUT_VERSION})
  on conflict (user_id) do update set about_version_seen = ${ABOUT_VERSION}`);

for (const name of SWITCHES) {
  await db.execute(sql`
    insert into flag_overrides (switch, scope, user_id, value, note, updated_by)
    values (${name}, 'user', ${viewer}, 'on', 'probe fixture', ${MARKER})`);
}

await db.execute(sql`
  insert into credit_grants (user_id, source, units, external_id, expires_at, subscription_id)
  values (${viewer}, 'plan', 50, ${PLAN_LOT}, now() + interval '30 days', ${`${PREFIX}-subscription`})`);

const friends = await import("../src/lib/social/friends");
await friends.ensureProfile(viewer, "Probe");
await friends.ensureProfile(FRIEND, "Probe Friend");
const invite = await friends.createInvite(FRIEND);
if (!invite.ok) throw new Error("createInvite refused");
const redeemed = await friends.redeemInvite(viewer, invite.token);
if (!redeemed.ok) throw new Error(`redeemInvite refused: ${JSON.stringify(redeemed)}`);

for (const [i, requester] of REQUESTERS.entries()) {
  await friends.ensureProfile(requester, `Probe Requester ${i + 1}`);
  await db.execute(sql`
    insert into friend_requests (requester_user_id, owner_user_id, via, state, sent_at)
    values (${requester}, ${viewer}, 'code', 'waiting', now())`);
}

console.log("seeded: About current, switches on for the viewer, plan lot, one friend, two waiting requests");
process.exit(0);
