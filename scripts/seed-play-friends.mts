// Seeds one friend, Peter (no decks), for the signed-in probe account, so `probe:play-entry`'s friends walk can seat a
// friend at /play and save the result to a friends table (life tracker entry, B2). It goes through the app's own
// invite path (`createInvite` then `redeemInvite`), as `seed-rule-zero-fixture.mts` does. A rerun is a no-op.
//
// SCRATCH BRANCH ONLY: it names its target and refuses anything else (`assertScratchBranch`).
//   pnpm tsx scripts/seed-play-friends.mts <scratch branch id> <viewer's Clerk user id>
// Prints the friend's display name on success.
//   pnpm tsx scripts/seed-play-friends.mts <scratch branch id> <viewer's Clerk user id> park|unpark
// `park` moves the viewer's decks to a parked owner id, so /play sees a viewer with no decks (fork B's zero-deck case);
// `unpark` moves them back. Both are no-ops when there is nothing to move.
import { requireEnv } from "./lib/env.mjs";
requireEnv(["DATABASE_URL"]);
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const [named, viewer, mode] = process.argv.slice(2);
if (!named || !viewer) throw new Error("usage: seed-play-friends.mts <scratch branch id> <viewer's user id>");
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: branch } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (branch[0]?.b !== named) throw new Error(`database reports ${branch[0]?.b}, not ${named}`);
assertScratchBranch(branch[0]?.b, "seed-play-friends");

if (mode === "park" || mode === "unpark") {
  const parked = `${viewer}:parked-by-probe`;
  const [from, to] = mode === "park" ? [viewer, parked] : [parked, viewer];
  const { rows: moved } = await db.execute<{ n: number }>(
    sql`with m as (update decks set user_id = ${to} where user_id = ${from} returning 1) select count(*)::int as n from m`,
  );
  console.log(`${mode}ed ${moved[0]?.n ?? 0}`);
  process.exit(0);
}
if (mode) throw new Error(`unknown mode ${mode}: park, unpark or none`);

const friends = await import("../src/lib/social/friends");
const PETER = "play-fixture-peter";
await friends.ensureProfile(viewer, "Probe");
await friends.ensureProfile(PETER, "Peter");
const { rows: linked } = await db.execute<{ n: number }>(
  sql`select count(*)::int as n from friend_links where user_id = ${viewer} and friend_user_id = ${PETER}`,
);
if (!linked[0]?.n) {
  const t = await friends.createInvite(PETER);
  if (!t.ok) throw new Error("createInvite refused");
  const r = await friends.redeemInvite(viewer, t.token);
  if (!r.ok) throw new Error(`redeemInvite refused: ${JSON.stringify(r)}`);
}
console.log("Peter");
process.exit(0);
