// Seeds the Shopping trade marks (friend trades addendum-shopping-marks) for the audit account, through the real writers,
// for the contact sheet and probe-shopping-trade-marks.mjs. Two friends sharing spares of five cards on the reader's
// Shopping list (cards a deck of the reader's needs and the reader does not own):
//   Pia  the trade friend: N[0] in the reader's open offer to Pia (dot, Offered, Open the trade ›), N[1] in an accepted
//        trade (tick, Accepted), N[2] in a traded trade (tick stays, C5), N[3] asked for by the reader, open (dot), and
//        N[4] spare, untouched (plain glyph).
//   Quin spares of N[0] and N[1] in no trade, so the same card's sheet draws Quin's row with Ask beside Pia's link.
// SCRATCH BRANCH ONLY: it names its target and refuses anything else. A rerun purges the previous run's friends first.
//   MARKS_FIXTURE_DATABASE_URL=postgres://... MARKS_FIXTURE_BRANCH=br-... MARKS_FIXTURE_USER=user_... \
//     pnpm tsx scripts/seed-shopping-marks-fixture.mts
import { randomUUID } from "node:crypto";
import "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const target = process.env.MARKS_FIXTURE_DATABASE_URL ?? process.env.DATABASE_URL;
const named = process.env.MARKS_FIXTURE_BRANCH;
const viewer = process.env.MARKS_FIXTURE_USER;
if (!target || !named || !viewer) throw new Error("set MARKS_FIXTURE_BRANCH and MARKS_FIXTURE_USER (and MARKS_FIXTURE_DATABASE_URL, or a DATABASE_URL)");
process.env.DATABASE_URL = target;
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: where } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (where[0]?.b !== named) throw new Error(`database reports ${where[0]?.b}, not ${named}`);
assertScratchBranch(where[0]?.b, "seed-shopping-marks-fixture");
const friends = await import("../src/lib/social/friends");
const pods = await import("../src/lib/social/pods");
const { shareSparesWith, loadFriendSpares } = await import("../src/lib/social/spares");
const trades = await import("../src/lib/social/trades");
const { applyCollectionChange } = await import("../src/lib/collection/write");
const { purgeAccount } = await import("../src/lib/account/purge");
const { askForSpare } = await import("../src/lib/social/spare-requests");
const { loadDeckNeed } = await import("../src/lib/decks/deck-need");

const { rows: old } = await db.execute<{ user_id: string }>(sql`select user_id from social_profiles where user_id like 'marks-fixture-%'`);
for (const o of old) await purgeAccount(o.user_id);
await db.execute(sql`delete from pods where owner_user_id = ${viewer} and name = 'Shopping marks fixture'`);

const printingOf = async (card: string) => {
  const { rows } = await db.execute<{ set_code: string; collector_number: string; scryfall_id: string }>(sql`
    select p.set_code, p.collector_number, p.scryfall_id from printings p where p.oracle_id = ${card} order by p.scryfall_id limit 1`);
  if (!rows[0]) throw new Error(`no printing of ${card}`);
  return { oracleId: card, setCode: rows[0].set_code, collectorNumber: rows[0].collector_number, scryfallId: rows[0].scryfall_id,
    finish: "nonfoil" as const, condition: null, quantity: 1 };
};
const add = async (u: string, cards: string[]) => {
  const result = await applyCollectionChange(u, { kind: "add", items: await Promise.all(cards.map(printingOf)) }, { id: randomUUID() });
  if (result.status !== "applied") throw new Error(`add refused: ${result.status}`);
};
const must = <T extends { ok: boolean }>(what: string, r: T): T & { ok: true } => {
  if (!r.ok) throw new Error(`${what} refused: ${JSON.stringify(r)}`);
  return r as T & { ok: true };
};

// Five Shopping cards with a printing, in name order so the list's first rows carry them.
const need = Object.keys(await loadDeckNeed(viewer));
if (need.length < 5) throw new Error("the reader's Shopping list is too short on this branch");
const { rows: picked } = await db.execute<{ oracle_id: string; name: string }>(sql`
  select c.oracle_id::text as oracle_id, c.name from cards c
  where c.oracle_id in (${sql.join(need.map((id) => sql`${id}::uuid`), sql`, `)}) and c.layout = 'normal'
    and exists (select 1 from printings p where p.oracle_id = c.oracle_id)
  order by c.name limit 5`);
if (picked.length < 5) throw new Error("not enough Shopping cards with a printing");
const N = picked.map((r) => r.oracle_id);
// The reader's own cards to give in each trade: owned, with art.
const { rows: yourCards } = await db.execute<{ oracle_id: string }>(sql`
  select distinct c.oracle_id from collection_items ci join cards c on c.oracle_id = ci.oracle_id
  where ci.user_id = ${viewer} and c.layout = 'normal' and c.image_uri is not null and c.type_line not like 'Basic%'
  order by c.oracle_id offset 260 limit 40`);

const me = await friends.ensureProfile(viewer, "Hugh");
const pod = await pods.createPod(viewer, "Shopping marks fixture");
if (!pod) throw new Error("createPod refused");
if (!(await shareSparesWith(viewer, pod.id, true))) throw new Error("shareSparesWith refused (reader)");
const tag = Date.now();
const mk = async (name: string, cards: string[]) => {
  const id = `marks-fixture-${name.toLowerCase()}-${tag}`;
  const p = await friends.ensureProfile(id, name);
  const invite = await friends.createInvite(viewer);
  if (!invite.ok) throw new Error("createInvite refused");
  await friends.redeemInvite(id, invite.token);
  if (!(await pods.addMember(viewer, pod.id, p.publicId))) throw new Error("addMember refused");
  if (!(await shareSparesWith(id, pod.id, true))) throw new Error(`shareSparesWith refused (${name})`);
  await add(id, cards);
  console.log(`${name.toUpperCase()}_PUBLIC_ID=${p.publicId}`);
  return { id, publicId: p.publicId };
};
const pia = await mk("Pia", N);
await mk("Quin", N.slice(0, 2));
const Y = (await loadFriendSpares(pia.id, yourCards.map((r) => r.oracle_id))).filter((s) => s.friend.publicId === me.publicId && s.spare > 0).map((s) => s.oracleId);
if (Y.length < 3) throw new Error(`only ${Y.length} of the reader's cards are spare`);

const head = async (tradeId: string) => {
  const { rows } = await db.execute<{ round: number; offered_at: Date }>(sql`
    select t.round, r.offered_at from trades t join trade_rounds r on r.trade_id = t.id and r.round = t.round where t.id = ${tradeId}`);
  if (!rows[0]) throw new Error(`no trade ${tradeId}`);
  return { round: rows[0].round, at: new Date(rows[0].offered_at).toISOString() };
};
const out = (k: string, v: string) => console.log(`${k}=${v}`);
const pause = () => new Promise((r) => setTimeout(r, 1100));

// Accepted, then traded, then the open offer last (one open offer per friend at a time).
for (const [i, key, traded] of [[1, "TRADE_ACCEPTED", false], [2, "TRADE_TRADED", true]] as const) {
  const made = must("propose to Pia", await trades.proposeTrade(viewer, pia.publicId, { theirs: [N[i]], yours: [Y[i]] }));
  const h = await head(made.id);
  must("Pia answers", await trades.answerTrade(pia.id, made.id, h.round, h.at, "yes"));
  if (traded) for (const u of [viewer, pia.id]) must("mark", await trades.markTraded(u, made.id));
  out(key, made.id);
  await pause();
}
const open = must("propose to Pia (open)", await trades.proposeTrade(viewer, pia.publicId, { theirs: [N[0]], yours: [Y[0]] }));
out("TRADE_OPEN", open.id);
const asked = await askForSpare(viewer, pia.publicId, N[3], {} as NodeJS.ProcessEnv);
if (!asked.ok) throw new Error(`ask refused: ${JSON.stringify(asked)}`);
picked.forEach((r, i) => out(`N${i}`, `${r.oracle_id} ${r.name}`));
// A deck of the reader's that needs N[0], for the deck page's Shopping view.
const { rows: deck } = await db.execute<{ id: string }>(sql`
  select d.id::text as id from decks d join deck_cards dc on dc.deck_id = d.id
  where d.user_id = ${viewer} and dc.oracle_id = ${N[0]}::uuid order by d.id limit 1`);
if (deck[0]) out("DECK_N0", deck[0].id);
console.log("seeded the shopping marks fixture");
