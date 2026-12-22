// Seeds the spare sheet's fixture (spare sheet decks R1) for the contact sheet and probe:spare-sheet. Two friends share
// spares with the reader's pod, and both spare the SAME card, one a deck of the reader's still needs (a Shopping body row):
//   Colin  the page friend (the probe opens his Spares tab)
//   Ana    another friend on that card, whose row gains Trade
// SCRATCH BRANCH ONLY: it names its target and refuses anything else, like seed-trade-many-cards-fixture.mts.
//   SHEET_FIXTURE_DATABASE_URL=postgres://... SHEET_FIXTURE_BRANCH=br-... SHEET_FIXTURE_USER=user_... \
//     pnpm tsx scripts/seed-spare-sheet-fixture.mts
import { randomUUID } from "node:crypto";
import "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
const target = process.env.SHEET_FIXTURE_DATABASE_URL;
const named = process.env.SHEET_FIXTURE_BRANCH;
const viewer = process.env.SHEET_FIXTURE_USER;
if (!target || !named || !viewer) throw new Error("set SHEET_FIXTURE_DATABASE_URL, SHEET_FIXTURE_BRANCH and SHEET_FIXTURE_USER");
process.env.DATABASE_URL = target;
const { db } = await import("../src/db");
const { sql } = await import("drizzle-orm");
const { rows: where } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
if (where[0]?.b !== named) throw new Error(`database reports ${where[0]?.b}, not ${named}`);
assertScratchBranch(where[0]?.b, "seed-spare-sheet-fixture");
const friends = await import("../src/lib/social/friends");
const pods = await import("../src/lib/social/pods");
const { shareSparesWith } = await import("../src/lib/social/spares");
const { applyCollectionChange } = await import("../src/lib/collection/write");
const { purgeAccount } = await import("../src/lib/account/purge");
const { loadDeckBuyRows } = await import("../src/lib/decks/availability-query");
const { decksByCard } = await import("../src/lib/decks/deck-need");

const { rows: old } = await db.execute<{ user_id: string }>(sql`select user_id from social_profiles where user_id like 'sheet-fixture-%'`);
for (const o of old) await purgeAccount(o.user_id);
await db.execute(sql`delete from pods where owner_user_id = ${viewer} and name = 'Spare sheet fixture'`);

// A card one of the reader's decks still lacks (a Shopping body row, no commander), that the reader does not own.
const buyRows = await loadDeckBuyRows(viewer);
const slots = (await db.execute<{ id: string; name: string; commander: string | null; partner: string | null }>(sql`
  select id, name, commander_oracle_id as commander, partner_oracle_id as partner from decks where user_id = ${viewer}
  order by lower(name), id`)).rows;
const names = Object.fromEntries(Object.entries(decksByCard(buyRows, slots)).map(([id, list]) => [id, list.map((d) => d.name)]));
const { rows: owned } = await db.execute<{ oracle_id: string }>(sql`select distinct oracle_id from collection_items where user_id = ${viewer}`);
const have = new Set(owned.map((r) => r.oracle_id));
const card = Object.keys(names).sort().find((id) => !have.has(id));
if (!card) throw new Error("no deck of the reader's lacks a card the reader does not own; seed a deck first");
console.log(`CARD=${card}`);
console.log(`DECKS=${JSON.stringify(names[card])}`);

const { rows: printing } = await db.execute<{ set_code: string; collector_number: string; scryfall_id: string }>(sql`
  select set_code, collector_number, scryfall_id from printings where oracle_id = ${card} order by scryfall_id limit 1`);
if (!printing[0]) throw new Error("no printing of that card");

const me = await friends.ensureProfile(viewer, "Hugh");
const pod = await pods.createPod(viewer, "Spare sheet fixture");
if (!pod) throw new Error("createPod refused");
if (!(await shareSparesWith(viewer, pod.id, true))) throw new Error("shareSparesWith refused (reader)");
const tag = Date.now();
for (const name of ["Colin", "Ana"]) {
  const id = `sheet-fixture-${name.toLowerCase()}-${tag}`;
  const p = await friends.ensureProfile(id, name);
  const invite = await friends.createInvite(viewer);
  if (!invite.ok) throw new Error("createInvite refused");
  await friends.redeemInvite(id, invite.token);
  if (!(await pods.addMember(viewer, pod.id, p.publicId))) throw new Error("addMember refused");
  if (!(await shareSparesWith(id, pod.id, true))) throw new Error(`shareSparesWith refused (${name})`);
  const result = await applyCollectionChange(id, {
    kind: "add",
    items: [{ oracleId: card, setCode: printing[0].set_code, collectorNumber: printing[0].collector_number, scryfallId: printing[0].scryfall_id,
      finish: "nonfoil" as const, condition: null, quantity: 1 }],
  }, { id: randomUUID() });
  if (result.status !== "applied") throw new Error(`add refused: ${result.status}`);
  console.log(`${name.toUpperCase()}_PUBLIC_ID=${p.publicId}`);
}
console.log(`READER_PUBLIC_ID=${me.publicId}`);
console.log("seeded the spare sheet fixture");
process.exit(0);
