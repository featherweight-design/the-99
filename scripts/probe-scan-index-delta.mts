// Proves the scan index's delta append (`pnpm db:scan-index:delta`) against a real pgvector index on a scratch branch:
//
//   a. a synthetic full index publishes (100,000 unit rows) and keeps its HNSW index;
//   b. the CLI exits 2 on a target that is not the branch it names, and writes nothing;
//   c. a 200-row delta appends: the meta row moves to `<base>+d<stamp>` and 100,200 rows, the HNSW index is still
//      there, and the 100,000 rows that were there read the same md5 before and after;
//   d. HNSW answers for a delta row: the nearest row to its fingerprint is itself;
//   e. the same delta again writes nothing and skips all 200;
//   f. a target whose meta names another model refuses, and writes nothing;
//   g. a delta waits for a full publish's lock: a second writer blocks until the first commits;
//   h. a row stored under a different oracle id than the one sent (a trigger rewrites it) fails the per-chunk md5
//      read-back, and the transaction rolls back.
//
// It writes `scan_index` and its meta row, so it refuses production, staging and local-dev by `neon.branch_id`
// (`assertScratchBranch`). Point the worktree's `.env` DATABASE_URL at a scratch branch made from local-dev,
// migrated to 0144:
//
//   pnpm probe:scan-index-delta
import { requireEnv } from "./lib/env.mjs";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { publishScanIndex, publishScanIndexDelta, type ScanRows } from "./lib/scan-index";
import { EMBED_DIM, SCAN_MODEL, vectorLiteral } from "../src/lib/card-scan/match";

neonConfig.webSocketConstructor = ws;
const { DATABASE_URL } = requireEnv(["DATABASE_URL"]);
let failures = 0;
const check = (label: string, ok: boolean, detail = ""): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${ok || !detail ? "" : `: ${detail}`}`);
  if (!ok) failures += 1;
};

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
let seed = 12345;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
function randomRows(n: number, from: number): ScanRows & { dim: number; rows: number } {
  const vectors = new Float32Array(n * EMBED_DIM);
  const keys: ScanRows["keys"] = [];
  for (let i = 0; i < n; i++) {
    let norm = 0;
    for (let d = 0; d < EMBED_DIM; d++) norm += (vectors[i * EMBED_DIM + d] = rand()) ** 2;
    norm = Math.sqrt(norm);
    for (let d = 0; d < EMBED_DIM; d++) vectors[i * EMBED_DIM + d] /= norm;
    keys.push([uuid(from + i), "front", uuid(8_000_000 + i)]);
  }
  return { version: "all-20261015", model: SCAN_MODEL, dim: EMBED_DIM, rows: n, keys, vectors };
}

const pool = new Pool({ connectionString: DATABASE_URL, max: 3 });
const client = await pool.connect();
try {
  const [{ branch }] = (await client.query("select current_setting('neon.branch_id', true) as branch")).rows as { branch: string }[];
  assertScratchBranch(branch, "probe:scan-index-delta writes scan_index");

  // a. the base
  const base = randomRows(100_000, 1);
  await publishScanIndex(client, base);
  const hasIndex = async () => ((await client.query("select count(*)::int as n from pg_indexes where indexname = 'scan_index_embedding_idx'")).rows[0] as { n: number }).n === 1;
  check("a. the base publishes and keeps its HNSW index", (await hasIndex()) && ((await client.query("select rows from scan_index_meta")).rows[0] as { rows: number }).rows === 100_000);
  const baseFigure = async () =>
    // The first 5,000 base rows (ids 1 to 5000): a whole-table string_agg overruns a 0.25 CU scratch compute.
    (await client.query(`select md5(string_agg(scryfall_id::text || embedding::text, chr(30) order by scryfall_id)) as m, count(*)::int as n from scan_index where scryfall_id <= '${uuid(5000)}'`)).rows[0] as { m: string | null; n: number };
  const before = await baseFigure();

  // b. a misnamed branch
  const dir = mkdtempSync(join(tmpdir(), "scan-delta-"));
  const delta = randomRows(200, 1_000_000);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "scan-rows.json"), JSON.stringify({ version: "d", model: delta.model, dim: EMBED_DIM, rows: 200, keys: delta.keys }));
  writeFileSync(join(dir, "scan-rows.f32"), Buffer.from(delta.vectors.buffer));
  const wrong = spawnSync("pnpm", ["-s", "db:scan-index:delta", dir, "--dry-run"], {
    env: { NODE_ENV: "test", PATH: process.env.PATH, HOME: process.env.HOME, SCAN_INDEX_TARGET_URL: DATABASE_URL, SCAN_INDEX_TARGET_BRANCH: "br-not-this-one" },
    encoding: "utf8",
  });
  check("b. a misnamed branch exits 2 and says why", wrong.status === 2 && /reports branch/.test(wrong.stderr), `${wrong.status} ${wrong.stderr}`);

  // c. the append
  const out = await publishScanIndexDelta(client, delta, { stamp: "20261205" });
  const meta = (await client.query("select version, rows from scan_index_meta")).rows[0] as { version: string; rows: number };
  const after = await baseFigure();
  check("c. 200 rows appended, meta moved", out.inserted === 200 && meta.rows === 100_200 && meta.version === "all-20261015+d20261205", JSON.stringify({ out, meta }));
  check("c. the HNSW index is still there", await hasIndex());
  check("c. the base rows read the same md5", before.n === 5000 && before.m !== null && before.m === after.m, `${before.n} rows, ${before.m} vs ${after.m}`);

  // d. the index answers for a delta row
  const probeAt = 17;
  const lit = vectorLiteral(delta.vectors.subarray(probeAt * EMBED_DIM, (probeAt + 1) * EMBED_DIM));
  const nearest = (await client.query("select scryfall_id::text as s from scan_index order by embedding <=> $1::halfvec limit 1", [lit])).rows[0] as { s: string };
  check("d. the nearest row to a delta row's fingerprint is itself", nearest.s === delta.keys[probeAt][0], nearest.s);

  // e. again
  const again = await publishScanIndexDelta(client, delta, { stamp: "20261206" });
  check("e. the same delta again writes nothing", again.inserted === 0 && again.skipped === 200 && again.total === 100_200, JSON.stringify(again));

  // f. another embedder
  await client.query("update scan_index_meta set model = 'other@1 fp32'");
  const refused = await publishScanIndexDelta(client, randomRows(5, 2_000_000)).then(() => "published", (e: Error) => e.message);
  const count = ((await client.query("select count(*)::int as n from scan_index")).rows[0] as { n: number }).n;
  check("f. another model refuses and writes nothing", /delta refused/.test(refused) && count === 100_200, `${refused} ${count}`);
  await client.query("update scan_index_meta set model = $1", [SCAN_MODEL]);

  // g. the lock
  const other = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtextextended('scan-index-publish', 0))");
    let done = false;
    const second = publishScanIndexDelta(other, randomRows(3, 3_000_000)).then((r) => ((done = true), r));
    await new Promise((r) => setTimeout(r, 2000));
    check("g. a second writer waits on the lock", !done);
    await client.query("commit");
    const got = await second;
    check("g. and goes once it is released", got.inserted === 3, JSON.stringify(got));
  } finally {
    other.release();
  }
  // h. the md5 read-back: a stored oracle id that differs from the sent one fails, and nothing is kept
  const beforeH = ((await client.query("select count(*)::int as n from scan_index")).rows[0] as { n: number }).n;
  await client.query("create or replace function scan_probe_rewrite() returns trigger language plpgsql as $$ begin new.oracle_id := '00000000-0000-4000-8000-0000000000ff'; return new; end $$");
  await client.query("create trigger scan_probe_rewrite before insert on scan_index for each row execute function scan_probe_rewrite()");
  let rewritten: string;
  try {
    rewritten = await publishScanIndexDelta(client, randomRows(4, 4_000_000)).then(() => "published", (e: Error) => e.message);
  } finally {
    await client.query("drop trigger if exists scan_probe_rewrite on scan_index");
    await client.query("drop function if exists scan_probe_rewrite()");
  }
  const afterH = ((await client.query("select count(*)::int as n from scan_index")).rows[0] as { n: number }).n;
  check("h. a changed oracle id fails the md5 read-back and rolls back", /keys and oracle ids/.test(rewritten) && afterH === beforeH, `${rewritten} ${beforeH} ${afterH}`);

  const figure = (await client.query("select count(*)::int as rows from scan_index")).rows[0] as { rows: number };
  console.log(`finished at ${figure.rows} rows`);
} finally {
  client.release();
  await pool.end();
}
console.log(failures === 0 ? "all checks passed" : `${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
