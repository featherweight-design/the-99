// Maybeboard, PR 1: the box's STORAGE, proved against a real Postgres by calling the real `parkFor`, `unparkFor`,
// `promoteFor`, `sendOutFor`, `undoFor`, `readMaybe`, `commitVersion` and `restoreDraftFromVersion`. What no unit test
// reaches is what the `after insert` trigger on `deck_cards` DOES: every writer of the 99 (a promote, a restore, a raw
// insert) must clear the box row, so "never in the list if in the 99" holds without the writer knowing the box exists.
//
// It writes a fixture under a per-run user_id and deletes it in a finally (deck_maybe_cards, deck_cards and
// deck_versions all cascade off decks). No begin/rollback: the functions under test go through the src/db singleton.
//
// Run it against a scratch Neon branch or local-dev: NEVER production or staging.
//
// Run: `pnpm probe:maybe`

import { requireEnv } from "./lib/env.mjs";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import ws from "ws";
import { commitVersion, restoreDraftFromVersion } from "../src/lib/decks/versions";
import { parkFor, promoteFor, readMaybe, sendOutFor, undoFor, unparkFor, type MaybeUndo } from "../src/lib/decks/maybe";

neonConfig.webSocketConstructor = ws;

const { DATABASE_URL } = requireEnv(["DATABASE_URL"]);
const pool = new Pool({ connectionString: DATABASE_URL });
const fixture = drizzle(pool);
const USER = `probe-maybe-${Date.now()}`;

let failures = 0;
const check = (label: string, actual: unknown, expected: unknown) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label} — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
};

const boxIds = async (deckId: string) => (await readMaybe(USER, deckId)).map((r) => r.oracleId).sort();
const rawBox = async (deckId: string) => (await fixture.execute<{ oracle_id: string }>(sql`
  select oracle_id from deck_maybe_cards where deck_id = ${deckId} order by oracle_id`)).rows.map((r) => r.oracle_id);

async function main() {
  const { rows: legends } = await fixture.execute<{ oracle_id: string }>(sql`
    select oracle_id from cards where type_line ~ 'Legendary Creature' and type_line !~ '\\mBasic\\M' order by oracle_id limit 1`);
  const { rows: spare } = await fixture.execute<{ oracle_id: string }>(sql`
    select oracle_id from cards
    where type_line !~ '\\mBasic\\M' and type_line !~ 'Legendary' and commander_legal and cardinality(color_identity) = 0
    order by oracle_id limit 4`);
  if (!legends[0] || spare.length < 4) throw new Error("fixture cards missing");
  const [A, B, C] = spare.map((r) => r.oracle_id);
  const commander = legends[0].oracle_id;

  const { rows: [deck] } = await fixture.execute<{ id: string }>(sql`
    insert into decks (user_id, name, commander_oracle_id) values (${USER}, 'probe maybe', ${commander}) returning id`);
  const deckId = deck.id;
  try {
    await fixture.execute(sql`insert into deck_cards (deck_id, oracle_id) values (${deckId}, ${A})`);

    // 1. park: a card outside the 99 lands on the box; the 99 is untouched.
    const parked = await parkFor(USER, deckId, B, "search");
    check("park B returns an Undo that unparks it", parked.ok && parked.undo?.op, "unpark");
    check("B is on the box", await boxIds(deckId), [B]);
    check("park again is idempotent, nothing to undo", (await parkFor(USER, deckId, B, "search")).ok && (await parkFor(USER, deckId, B, "search")), { ok: true, changed: false, undo: null, deckChanged: false });

    // 2. a card the 99 holds, or the commander, is refused in words and never lands.
    check("park A (in the 99) is refused", (await parkFor(USER, deckId, A, "details")).ok, false);
    check("park the commander is refused", (await parkFor(USER, deckId, commander, "details")).ok, false);
    check("box still [B]", await rawBox(deckId), [B]);

    // 3. promote: the trigger clears the box row on the insert into deck_cards.
    const promoted = await promoteFor(USER, deckId, B);
    check("promote B is ok and changed the deck", promoted.ok && promoted.deckChanged, true);
    check("B left the box (trigger)", await rawBox(deckId), []);
    const inDeck = await fixture.execute(sql`select 1 from deck_cards where deck_id = ${deckId} and oracle_id = ${B}`);
    check("B is in the 99", inDeck.rows.length, 1);

    // 4. undo of a promote: B leaves the 99 and returns to the box with its source.
    const undoPromote = promoted.ok ? promoted.undo : null;
    check("promote's Undo is sendOut with the source", undoPromote && [undoPromote.op, undoPromote.source], ["sendOut", "search"]);
    await undoFor(USER, deckId, undoPromote as MaybeUndo);
    check("after undo: B on the box again", await rawBox(deckId), [B]);
    check("after undo: B not in the 99", (await fixture.execute(sql`select 1 from deck_cards where deck_id = ${deckId} and oracle_id = ${B}`)).rows.length, 0);

    // 5. sendOut a 99 card (a Proposed cut): it leaves the 99 and lands on the box in one move; undo promotes it back.
    const sent = await sendOutFor(USER, deckId, A, "cuts");
    check("sendOut A ok", sent.ok && sent.deckChanged, true);
    check("box [A, B]", await rawBox(deckId), [A, B].sort());
    await undoFor(USER, deckId, (sent as { undo: MaybeUndo }).undo);
    check("undo of sendOut: A back in the 99, off the box", [await rawBox(deckId), (await fixture.execute(sql`select 1 from deck_cards where deck_id = ${deckId} and oracle_id = ${A}`)).rows.length], [[B], 1]);
    check("sendOut a card the deck does not hold is refused", (await sendOutFor(USER, deckId, C, "cuts")).ok, false);

    // 6. unpark and its undo keep the source and the date.
    const before = (await readMaybe(USER, deckId))[0];
    const un = await unparkFor(USER, deckId, B);
    check("unpark B empties the box", await rawBox(deckId), []);
    await undoFor(USER, deckId, (un as { undo: MaybeUndo }).undo);
    const after = (await readMaybe(USER, deckId))[0];
    check("undo of unpark restores source and date", [after.source, after.addedAt], [before.source, before.addedAt]);

    // 7. the trigger holds for a writer that knows nothing of the box: a raw insert and a draft restore.
    await fixture.execute(sql`insert into deck_maybe_cards (deck_id, oracle_id, source) values (${deckId}, ${C}, 'search')`);
    await fixture.execute(sql`insert into deck_cards (deck_id, oracle_id) values (${deckId}, ${C})`);
    check("a raw deck_cards insert clears the box row", await rawBox(deckId), [B]);

    const { version } = await commitVersion(deckId, null, undefined, undefined);
    await fixture.execute(sql`delete from deck_cards where deck_id = ${deckId} and oracle_id = ${C}`);
    await fixture.execute(sql`insert into deck_maybe_cards (deck_id, oracle_id, source) values (${deckId}, ${C}, 'cuts')`);
    check("C on the box after leaving the 99", await rawBox(deckId), [B, C].sort());
    await restoreDraftFromVersion(deckId, version.id);
    check("a restore that re-inserts C clears its box row; the box is not versioned, so B stays", await rawBox(deckId), [B]);

    // 8. a stacked card is invisible to the read even if a row is left behind (the basic-land case).
    await fixture.execute(sql`insert into deck_maybe_cards (deck_id, oracle_id, source) values (${deckId}, ${A}, 'search')`);
    check("readMaybe leaves out a card the 99 holds", await boxIds(deckId), [B]);
  } finally {
    await fixture.execute(sql`delete from decks where id = ${deckId}`);
    await pool.end();
  }
  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
