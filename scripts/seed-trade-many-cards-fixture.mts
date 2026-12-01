// Seeds the many-cards trade boxes (friend trades addendum "many cards on one side") for the contact sheet and
// probe:trade-many-cards. Two friends share spares with the reader's pod:
//   Wen  Wen's open offer: 15 cards from Wen for 9 of the reader's (the box reads `theirs`; Counter opens the
//        composing box with both lists long).
//   Xia  a traded trade: 12 cards from Xia for 6 of the reader's (the read states keep stored order).
// SCRATCH BRANCH ONLY: it names its target and refuses anything else, like seed-trade-sheet-fixture.mts.
//   MANY_FIXTURE_DATABASE_URL=postgres://... MANY_FIXTURE_BRANCH=br-... MANY_FIXTURE_USER=user_... \
//     pnpm tsx scripts/seed-trade-many-cards-fixture.mts
import { randomUUID } from "node:crypto";
import "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const target = process.env.MANY_FIXTURE_DATABASE_URL;
const named = process.env.MANY_FIXTURE_BRANCH;
const viewer = process.env.MANY_FIXTURE_USER;
if (!target || !named || !viewer) throw new Error("set MANY_FIXTURE_DATABASE_URL, MANY_FIXTURE_BRANCH and MANY_FIXTURE_USER");
process.env.DATABASE_URL = target;
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: where } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (where[0]?.b !== named) throw new Error(`database reports ${where[0]?.b}, not ${named}`);
assertScratchBranch(where[0]?.b, "seed-trade-many-cards-fixture");
const friends = await import("../src/lib/social/friends");
const pods = await import("../src/lib/social/pods");
const { shareSparesWith, loadFriendSpares } = await import("../src/lib/social/spares");
const trades = await import("../src/lib/social/trades");
const { applyCollectionChange } = await import("../src/lib/collection/write");
const { purgeAccount } = await import("../src/lib/account/purge");

const { rows: old } = await db.execute<{ user_id: string }>(sql`select user_id from social_profiles where user_id like 'many-fixture-%'`);
for (const o of old) await purgeAccount(o.user_id);
await db.execute(sql`delete from pods where owner_user_id = ${viewer} and name = 'Many cards fixture'`);

const printingOf = async (card: string) => {
  const { rows } = await db.execute<{ set_code: string; collector_number: string; scryfall_id: string }>(sql`
    select p.set_code, p.collector_number, p.scryfall_id from printings p where p.oracle_id = ${card} order by p.scryfall_id limit 1`);
  if (!rows[0]) throw new Error(`no printing of ${card}`);
  return { oracleId: card, setCode: rows[0].set_code, collectorNumber: rows[0].collector_number, scryfallId: rows[0].scryfall_id,
    finish: "nonfoil" as const, condition: null, quantity: 1 };
};
const must = <T extends { ok: boolean }>(what: string, r: T): T & { ok: true } => {
  if (!r.ok) throw new Error(`${what} refused: ${JSON.stringify(r)}`);
  return r as T & { ok: true };
};
const { rows: theirCards } = await db.execute<{ oracle_id: string }>(sql`
  select c.oracle_id from cards c where c.layout = 'normal' and c.image_uri is not null and c.type_line not like 'Basic%'
    and exists (select 1 from printings p where p.oracle_id = c.oracle_id)
    and not exists (select 1 from collection_items ci where ci.user_id = ${viewer} and ci.oracle_id = c.oracle_id)
  order by c.oracle_id offset 700 limit 40`);
const { rows: yourCards } = await db.execute<{ oracle_id: string }>(sql`
  select distinct c.oracle_id from collection_items ci join cards c on c.oracle_id = ci.oracle_id
  where ci.user_id = ${viewer} and c.layout = 'normal' and c.image_uri is not null and c.type_line not like 'Basic%'
  order by c.oracle_id offset 200 limit 60`);
if (theirCards.length < 40 || yourCards.length < 30) throw new Error("not enough cards on this branch");
const R = theirCards.map((r) => r.oracle_id);

const me = await friends.ensureProfile(viewer, "Hugh");
const pod = await pods.createPod(viewer, "Many cards fixture");
if (!pod) throw new Error("createPod refused");
if (!(await shareSparesWith(viewer, pod.id, true))) throw new Error("shareSparesWith refused (reader)");
const tag = Date.now();
const mk = async (name: string, cards: string[]) => {
  const id = `many-fixture-${name.toLowerCase()}-${tag}`;
  const p = await friends.ensureProfile(id, name);
  const invite = await friends.createInvite(viewer);
  if (!invite.ok) throw new Error("createInvite refused");
  await friends.redeemInvite(id, invite.token);
  if (!(await pods.addMember(viewer, pod.id, p.publicId))) throw new Error("addMember refused");
  if (!(await shareSparesWith(id, pod.id, true))) throw new Error(`shareSparesWith refused (${name})`);
  const result = await applyCollectionChange(id, { kind: "add", items: await Promise.all(cards.map(printingOf)) }, { id: randomUUID() });
  if (result.status !== "applied") throw new Error(`add refused: ${result.status}`);
  console.log(`${name.toUpperCase()}_PUBLIC_ID=${p.publicId}`);
  return { id, publicId: p.publicId };
};
const wen = await mk("Wen", R.slice(0, 20));
const xia = await mk("Xia", R.slice(20, 40));
const Y = (await loadFriendSpares(wen.id, yourCards.map((r) => r.oracle_id))).filter((s) => s.friend.publicId === me.publicId && s.spare > 0).map((s) => s.oracleId);
if (Y.length < 16) throw new Error(`only ${Y.length} of the reader's cards are spare`);

const head = async (tradeId: string) => {
  const { rows } = await db.execute<{ round: number; offered_at: Date }>(sql`
    select t.round, r.offered_at from trades t join trade_rounds r on r.trade_id = t.id and r.round = t.round where t.id = ${tradeId}`);
  if (!rows[0]) throw new Error(`no trade ${tradeId}`);
  return { round: rows[0].round, at: new Date(rows[0].offered_at).toISOString() };
};
const pause = () => new Promise((r) => setTimeout(r, 1100));

const made = must("propose to Xia", await trades.proposeTrade(viewer, xia.publicId, { theirs: R.slice(20, 32), yours: Y.slice(0, 6) }));
const h = await head(made.id);
must("Xia answers", await trades.answerTrade(xia.id, made.id, h.round, h.at, "yes"));
for (const u of [viewer, xia.id]) must("mark", await trades.markTraded(u, made.id));
console.log(`TRADE_TRADED=${made.id}`);
await pause();
const offer = must("Wen proposes", await trades.proposeTrade(wen.id, me.publicId, { theirs: Y.slice(6, 15), yours: R.slice(0, 15) }));
console.log(`TRADE_THEIRS=${offer.id}`);
console.log("seeded the many cards fixture");
process.exit(0);
