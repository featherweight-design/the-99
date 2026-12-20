/**
 * Clone Hugh's PRODUCTION account onto STAGING as the guided eval's account (Hugh, 2026-12-20: "copy my user from
 * production to staging; my staging decks are likely out of date").
 *
 * WHAT IS COPIED: what decides a guided build's pool and money, and nothing else. The collection (every row, the owner
 * swapped); each deck's commanders and card list (new deck ids); each deck's NEWEST version with its cards and their
 * `since`, because the claim model counts a hard (held) claim only from a sleeved deck's newest version; each deck's
 * proxies, which ask nothing of the collection; and the account's reservations (`card_assignments`) and pulls
 * (`pull_releases`), which the claim model also reads. So it sees the same spare and held copies production does.
 * Not copied: older versions, games, notes, tags, folders, printings, uploads; nothing the fill, the run or the scorers
 * read.
 *
 * ONE WAY. The source is opened in a `read only` transaction; the target must report the staging branch by Neon branch
 * id; the target account must carry the `eval_guided_` prefix. The target account's own decks and collection are
 * replaced in one transaction. The park account (earlier runs' decks) is never touched.
 *
 * Runs in the `Guided eval` workflow, where both URLs are environment secrets: no row leaves the runner, and the run
 * prints counts only.
 *
 *   CLONE_SOURCE_URL=<prod> CLONE_FROM_USER_ID=user_… CLONE_TARGET_URL=<staging> EVAL_GUIDED_USER_ID=eval_guided_… \
 *     tsx scripts/eval/guided/clone.mts [--dry-run]
 */
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { assertEvalUser, STAGING_BRANCH_ID } from "./app.mjs";

neonConfig.webSocketConstructor = ws;

const env = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`clone: ${name} is not set`);
  return v;
};

const DRY = process.argv.includes("--dry-run");
const source = new Pool({ connectionString: env("CLONE_SOURCE_URL") });
const target = new Pool({ connectionString: env("CLONE_TARGET_URL") });
const fromUser = env("CLONE_FROM_USER_ID");
const asUser = assertEvalUser(process.env.EVAL_GUIDED_USER_ID, "EVAL_GUIDED_USER_ID");

const branchOf = async (pool: Pool) => ((await pool.query("select current_setting('neon.branch_id', true) as b")).rows[0] as { b: string | null }).b;
const [srcBranch, dstBranch] = await Promise.all([branchOf(source), branchOf(target)]);
if (dstBranch !== STAGING_BRANCH_ID) throw new Error(`clone: the target reports ${dstBranch ?? "no branch"}, not staging; refusing`);
if (srcBranch === dstBranch) throw new Error("clone: source and target are the same branch; refusing");

type Row = Record<string, unknown>;
const src = await source.connect();
let collection: Row[] = [];
let deckRows: Row[] = [];
let cardRows: Row[] = [];
let versionRows: Row[] = [];
let versionCardRows: Row[] = [];
let proxyRows: Row[] = [];
let assignmentRows: Row[] = [];
let releaseRows: Row[] = [];
try {
  await src.query("begin isolation level repeatable read read only");
  collection = (await src.query("select user_id, oracle_id, quantity, set_code, condition, scryfall_id, collector_number, finish, added_at, added_exact from collection_items where user_id = $1", [fromUser])).rows as Row[];
  deckRows = (await src.query("select id, name, commander_oracle_id, partner_oracle_id, filled, created_at from decks where user_id = $1 order by created_at", [fromUser])).rows as Row[];
  const ids = deckRows.map((d) => d.id);
  if (ids.length > 0) {
    cardRows = (await src.query("select deck_id, oracle_id, quantity from deck_cards where deck_id = any($1)", [ids])).rows as Row[];
    proxyRows = (await src.query("select deck_id, oracle_id, created_at from deck_proxies where deck_id = any($1)", [ids])).rows as Row[];
    assignmentRows = (await src.query("select oracle_id, deck_id, copies, created_at from card_assignments where user_id = $1 and deck_id = any($2)", [fromUser, ids])).rows as Row[];
    releaseRows = (await src.query(
      "select source_deck_id, oracle_id, asking_deck_id, copies, created_at from pull_releases where user_id = $1 and source_deck_id = any($2) and asking_deck_id = any($2)", [fromUser, ids])).rows as Row[];
    versionRows = (await src.query(
      `select distinct on (deck_id) id, deck_id, number, committed_at, commander_oracle_id, partner_oracle_id, commander_since, partner_since
       from deck_versions where deck_id = any($1) order by deck_id, number desc`, [ids])).rows as Row[];
    versionCardRows = versionRows.length === 0 ? [] : (await src.query(
      "select version_id, oracle_id, quantity, since from deck_version_cards where version_id = any($1)", [versionRows.map((v) => v.id)])).rows as Row[];
  }
  await src.query("commit");
} finally {
  src.release();
  await source.end();
}
if (deckRows.length === 0 || collection.length === 0) throw new Error("clone: the source account has no decks or no collection; refusing before any write");
console.log(`clone: ${collection.length} collection rows, ${deckRows.length} decks (${versionRows.length} sleeved), ${cardRows.length} deck card rows, ${versionCardRows.length} version card rows, ${proxyRows.length} proxies, ${assignmentRows.length} reservations, ${releaseRows.length} pulls`);
if (DRY) {
  console.log("clone: dry run, nothing written");
  await target.end();
  process.exit(0);
}

const CHUNK = 500;
const dst = await target.connect();
try {
  await dst.query("begin");
  const insert = async (table: string, rows: Row[]) => {
    if (rows.length === 0) return;
    const cols = Object.keys(rows[0]);
    for (let i = 0; i < rows.length; i += CHUNK) {
      const values: unknown[] = [];
      const tuples = rows.slice(i, i + CHUNK).map((row) => `(${cols.map((c) => { values.push(row[c]); return `$${values.length}`; }).join(", ")})`);
      await dst.query(`insert into ${table} (${cols.map((c) => `"${c}"`).join(", ")}) values ${tuples.join(", ")}`, values);
    }
  };
  // The eval account's earlier clone goes first: decks cascade their cards and guided runs.
  await dst.query("delete from decks where user_id = $1", [asUser]);
  await dst.query("delete from collection_items where user_id = $1", [asUser]);
  // Reservations and pulls cascade with their decks; any left under the account point at no deck of it.
  await dst.query("delete from card_assignments where user_id = $1", [asUser]);
  await dst.query("delete from pull_releases where user_id = $1", [asUser]);
  await insert("collection_items", collection.map((r) => ({ ...r, user_id: asUser })));
  const newId = new Map<unknown, string>();
  for (const d of deckRows) {
    const { rows } = await dst.query(
      "insert into decks (user_id, name, commander_oracle_id, partner_oracle_id, filled, created_at) values ($1, $2, $3, $4, $5, $6) returning id",
      [asUser, d.name, d.commander_oracle_id, d.partner_oracle_id, d.filled, d.created_at],
    );
    newId.set(d.id, (rows[0] as { id: string }).id);
  }
  await insert("deck_cards", cardRows.map((r) => ({ deck_id: newId.get(r.deck_id), oracle_id: r.oracle_id, quantity: r.quantity })));
  await insert("deck_proxies", proxyRows.map((r) => ({ deck_id: newId.get(r.deck_id), oracle_id: r.oracle_id, created_at: r.created_at })));
  await insert("card_assignments", assignmentRows.map((r) => ({ user_id: asUser, oracle_id: r.oracle_id, deck_id: newId.get(r.deck_id), copies: r.copies, created_at: r.created_at })));
  await insert("pull_releases", releaseRows.map((r) => ({
    user_id: asUser, source_deck_id: newId.get(r.source_deck_id), oracle_id: r.oracle_id, asking_deck_id: newId.get(r.asking_deck_id), copies: r.copies, created_at: r.created_at,
  })));
  const newVersion = new Map<unknown, string>();
  for (const v of versionRows) {
    const { rows } = await dst.query(
      `insert into deck_versions (deck_id, number, committed_at, commander_oracle_id, partner_oracle_id, commander_since, partner_since)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [newId.get(v.deck_id), v.number, v.committed_at, v.commander_oracle_id, v.partner_oracle_id, v.commander_since, v.partner_since],
    );
    newVersion.set(v.id, (rows[0] as { id: string }).id);
  }
  await insert("deck_version_cards", versionCardRows.map((r) => ({ version_id: newVersion.get(r.version_id), oracle_id: r.oracle_id, quantity: r.quantity, since: r.since })));
  await dst.query("commit");
  console.log(`clone: written under the eval account`);
} catch (err) {
  await dst.query("rollback").catch(() => undefined);
  throw err;
} finally {
  dst.release();
  await target.end();
}
