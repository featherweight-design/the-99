/**
 * Clone Hugh's PRODUCTION account onto STAGING as the guided eval's account (Hugh, 2026-12-20: "copy my user from
 * production to staging; my staging decks are likely out of date").
 *
 * WHAT IS COPIED: what decides a guided build's pool and money, and nothing else. The collection (every row, the owner
 * swapped), and each deck's commanders and card list (new deck ids), so the claim model sees the same spare and held
 * copies production does. Not copied: versions, games, notes, tags, folders, proxies, printings, uploads; nothing the
 * fill, the run or the scorers read.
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
try {
  await src.query("begin isolation level repeatable read read only");
  collection = (await src.query("select user_id, oracle_id, quantity, set_code, condition, scryfall_id, collector_number, finish, added_at, added_exact from collection_items where user_id = $1", [fromUser])).rows as Row[];
  deckRows = (await src.query("select id, name, commander_oracle_id, partner_oracle_id, filled, created_at from decks where user_id = $1 order by created_at", [fromUser])).rows as Row[];
  cardRows = deckRows.length === 0 ? [] : (await src.query("select deck_id, oracle_id, quantity from deck_cards where deck_id = any($1)", [deckRows.map((d) => d.id)])).rows as Row[];
  await src.query("commit");
} finally {
  src.release();
  await source.end();
}
if (deckRows.length === 0 || collection.length === 0) throw new Error("clone: the source account has no decks or no collection; refusing before any write");
console.log(`clone: ${collection.length} collection rows, ${deckRows.length} decks, ${cardRows.length} deck card rows`);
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
  await dst.query("commit");
  console.log(`clone: written under the eval account`);
} catch (err) {
  await dst.query("rollback").catch(() => undefined);
  throw err;
} finally {
  dst.release();
  await target.end();
}
