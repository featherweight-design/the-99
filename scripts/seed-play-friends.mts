// Seeds one friend, Peter (no decks), for the signed-in probe account, so `probe:play-entry`'s friends walk can seat a
// friend at /play and save the result to a friends table (life tracker entry, B2). It goes through the app's own
// invite path (`createInvite` then `redeemInvite`), as `seed-rule-zero-fixture.mts` does. A rerun is a no-op.
//
// SCRATCH BRANCH ONLY: it names its target and refuses anything else (`assertScratchBranch`).
//   PLAY_FRIENDS_BRANCH=br-... PLAY_FRIENDS_USER=user_... pnpm tsx scripts/seed-play-friends.mts
// Prints the friend's display name on success.
import { requireEnv } from "./lib/env.mjs";
requireEnv(["DATABASE_URL"]);
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const named = process.env.PLAY_FRIENDS_BRANCH;
const viewer = process.env.PLAY_FRIENDS_USER;
if (!named || !viewer) throw new Error("set PLAY_FRIENDS_BRANCH and PLAY_FRIENDS_USER");
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: branch } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (branch[0]?.b !== named) throw new Error(`database reports ${branch[0]?.b}, not ${named}`);
assertScratchBranch(branch[0]?.b, "seed-play-friends");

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
