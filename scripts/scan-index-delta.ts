// Appends new printings to card scanning's server index without replacing it (plan `2026-10-16-card-scan.md`):
//
//   SCAN_INDEX_TARGET_URL=<url> SCAN_INDEX_TARGET_BRANCH=br-... pnpm db:scan-index:delta <dir> [--dry-run] [--repair]
//
// `<dir>` holds `scan-rows.json` and `scan-rows.f32` in the exporter's format, carrying ONLY the rows to add. The
// `db:seed:scan-index` rules apply: the target is never defaulted, and the database must report exactly the branch
// the caller named, by `neon.branch_id`, or the run exits 2 having written nothing. A staging or production target
// is written by a dispatched workflow, never from a local shell.
//
// The delta's rows are checked whole (model, dimension, keys, unit length) and against the target's index (same
// model, at least the full index's floor under it, at most `MAX_DELTA_ROWS` rows) before one row is written; the
// append is one transaction (`publishScanIndexDelta`), read back and counted before it commits. A key the index
// already holds is left alone; `--repair` replaces it. An empty delta is a clean no-op. `--dry-run` checks and
// writes nothing.
import "./lib/env.mjs";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { EMBED_DIM } from "../src/lib/card-scan/match";
import { publishScanIndexDelta, readScanRows, scanDeltaRefusal } from "./lib/scan-index";

neonConfig.webSocketConstructor = ws;

const url = process.env.SCAN_INDEX_TARGET_URL;
const named = process.env.SCAN_INDEX_TARGET_BRANCH;
const dir = process.argv.slice(2).find((a) => !a.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
const repair = process.argv.includes("--repair");

async function main(): Promise<number> {
  if (!url || !named || !dir) {
    console.error("SCAN_INDEX_TARGET_URL, SCAN_INDEX_TARGET_BRANCH and the rows' directory are all required and never defaulted.");
    return 2;
  }
  const rows = readScanRows(dir);
  if (rows.rows === 0 && rows.keys.length === 0) {
    console.log("the delta holds no rows; nothing to do.");
    return 0;
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();
  try {
    const [{ branch }] = (await client.query("select current_setting('neon.branch_id', true) as branch")).rows as { branch: string | null }[];
    if (branch !== named) {
      console.error(`refusing: the database reports branch ${branch ?? "(unknown)"}, not ${named}. Nothing was written.`);
      return 2;
    }
    const ready = (await client.query("select to_regclass('scan_index') is not null as ok")).rows[0] as { ok: boolean };
    if (!ready.ok) {
      console.error("refusing: scan_index does not exist here yet. Run it after this database's migration 0137.");
      return 2;
    }
    const meta = (await client.query("select version, model, rows from scan_index_meta where id = 1")).rows[0] as
      | { version: string; model: string; rows: number }
      | undefined;
    // The size the publisher itself checks: the table's count, not the meta row's.
    const held = ((await client.query("select count(*)::int as n from scan_index")).rows[0] as { n: number }).n;
    const refusal = scanDeltaRefusal({ ...rows, dim: rows.dim ?? EMBED_DIM }, meta ? { model: meta.model, rows: held } : null);
    if (refusal) {
      console.error(`refusing: ${refusal}. Nothing was written.`);
      return 2;
    }
    console.log(`${named}: index ${meta?.version}, ${held} rows; delta ${rows.rows} rows, ${rows.model}`);
    if (dryRun) {
      console.log("dry run: the delta and the target check out; nothing written.");
      return 0;
    }
    const t0 = Date.now();
    const out = await publishScanIndexDelta(client, rows, { repair, log: (s) => console.log(s) });
    console.log(`appended ${out.inserted} rows (${out.skipped} already held, ${out.replaced} replaced): ${out.total} rows, version ${out.version}, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    return 0;
  } finally {
    client.release();
    await pool.end();
  }
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
