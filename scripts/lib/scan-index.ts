// Card scanning's server index: reading the exporter's files and publishing them (plan `2026-10-16-card-scan.md`).
// `pnpm db:seed:scan-index` and `pnpm probe:card-scan-match` share it, so the probe proves the publish the ingest runs.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PoolClient } from "@neondatabase/serverless";
import { EMBED_DIM, SCAN_MODEL, vectorLiteral } from "../../src/lib/card-scan/match";

export type ScanRows = {
  version: string;
  model: string;
  keys: [scryfallId: string, face: string, oracleId: string][];
  /** rows × dim, unit length. */
  vectors: Float32Array;
  /**
   * Each row's embedding as the source database printed it, when the rows come from one (the copy). Written as given,
   * because a halfvec read into floats and printed again does not always land on the same fp16 value.
   */
  literals?: string[];
};

/** The fewest rows a real index publishes: the every-printing gallery held 103,823 on 2026-10-14. */
export const MIN_ROWS = 100_000;
/** How far from unit length a row may be. */
const NORM_TOLERANCE = 1e-3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The most rows a delta appends: past this a new embedder run belongs in a full publish, not an append. */
export const MAX_DELTA_ROWS = 20_000;
/** How close a stored fingerprint must sit to the one sent (cosine): fp16 rounding is far inside this. */
const READBACK_MIN_COSINE = 0.999;
/**
 * One lock for every writer of the index: a full publish and a delta never interleave. A transaction-scoped
 * advisory lock, so a commit, a rollback or a dropped connection releases it.
 */
const PUBLISH_LOCK_SQL = "select pg_advisory_xact_lock(hashtextextended('scan-index-publish', 0))";
/** Rows per insert statement: a row's text form is about 2.5KB, so a statement is about 1.3MB. */
const BATCH = 500;

/** Reads `scan-rows.json` and `scan-rows.f32` from `dir`. */
export function readScanRows(dir: string): ScanRows & { dim: number; rows: number } {
  const meta = JSON.parse(readFileSync(join(dir, "scan-rows.json"), "utf8")) as {
    version: string; model: string; dim: number; rows: number; keys: [string, string, string][];
  };
  const bin = readFileSync(join(dir, "scan-rows.f32"));
  const vectors = new Float32Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  return { ...meta, vectors };
}

/** Why these rows must not be published, or null. Checked before the target is touched. */
export function scanRowsRefusal(r: ScanRows & { dim: number; rows: number }, minRows = MIN_ROWS): string | null {
  if (r.model !== SCAN_MODEL) return `model is ${r.model}, not ${SCAN_MODEL}`;
  if (r.dim !== EMBED_DIM) return `dim is ${r.dim}, not ${EMBED_DIM}`;
  if (r.keys.length !== r.rows) return `${r.keys.length} keys for ${r.rows} rows`;
  if (r.vectors.length !== r.rows * EMBED_DIM) return `${r.vectors.length} values for ${r.rows} rows of ${EMBED_DIM}`;
  if (r.rows < minRows) return `${r.rows} rows, under the floor of ${minRows}`;
  const seen = new Set<string>();
  for (let i = 0; i < r.rows; i++) {
    const [sid, face, oid] = r.keys[i];
    if (!UUID.test(sid) || !UUID.test(oid) || (face !== "front" && face !== "back")) return `row ${i} has a bad key`;
    if (seen.has(`${sid}_${face}`)) return `row ${i} repeats ${sid} ${face}`;
    seen.add(`${sid}_${face}`);
    let n = 0;
    for (let d = 0; d < EMBED_DIM; d++) {
      const x = r.vectors[i * EMBED_DIM + d];
      if (!Number.isFinite(x)) return `row ${i} holds a non-finite value`;
      n += x * x;
    }
    if (Math.abs(Math.sqrt(n) - 1) > NORM_TOLERANCE) return `row ${i} is not unit length`;
  }
  return null;
}

/** The `values` list and its parameters for rows `start` to `end`: one `($1::uuid, $2, $3::uuid, $4::halfvec)` tuple a row. */
function rowBatch(r: ScanRows, start: number, end: number): { values: string; params: string[] } {
  const params: string[] = [];
  const values: string[] = [];
  for (let i = start; i < end; i++) {
    const [sid, face, oid] = r.keys[i];
    const p = params.length;
    params.push(sid, face, oid, r.literals?.[i] ?? vectorLiteral(r.vectors.subarray(i * EMBED_DIM, (i + 1) * EMBED_DIM)));
    values.push(`($${p + 1}::uuid, $${p + 2}, $${p + 3}::uuid, $${p + 4}::halfvec(${EMBED_DIM}))`);
  }
  return { values: values.join(","), params };
}

/** One parameterised statement against the target: a `PoolClient`'s `query`, shaped down to what the publish uses. */
export type ScanQuery = (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;

/**
 * The publish's statements, inside a transaction the caller opened: the old rows and the index go, the new rows go
 * in, the index is built again, the meta row is written and the count is checked. `beforeCommit` runs last, still
 * inside the transaction (the copy's verify against its source); throwing from it rolls everything back.
 */
export async function publishScanIndexIn(
  q: ScanQuery,
  r: ScanRows,
  log: (s: string) => void = () => {},
  beforeCommit: () => Promise<void> = async () => {},
): Promise<void> {
  const rows = r.keys.length;
  await q(PUBLISH_LOCK_SQL);
  await q("set local maintenance_work_mem = '256MB'");
  await q("drop index if exists scan_index_embedding_idx");
  await q("delete from scan_index");
  for (let start = 0; start < rows; start += BATCH) {
    const end = Math.min(rows, start + BATCH);
    const { values, params } = rowBatch(r, start, end);
    await q(`insert into scan_index (scryfall_id, face, oracle_id, embedding) values ${values}`, params);
    if ((start / BATCH) % 40 === 0) log(`  ${end} of ${rows} rows`);
  }
  log("  building the HNSW index");
  await q("create index scan_index_embedding_idx on scan_index using hnsw (embedding halfvec_cosine_ops)");
  await q(
    `insert into scan_index_meta (id, version, model, rows, published_at) values (1, $1, $2, $3, now())
     on conflict (id) do update set version = excluded.version, model = excluded.model, rows = excluded.rows, published_at = now()`,
    [r.version, r.model, rows],
  );
  const [{ n }] = (await q("select count(*)::int as n from scan_index")).rows as { n: number }[];
  if (n !== rows) throw new Error(`published ${n} rows, expected ${rows}`);
  await beforeCommit();
}

/**
 * `publishScanIndexIn` in a transaction of its own on `client`: the index and its meta row are replaced in ONE
 * transaction. The HNSW index is dropped first and built
 * after the rows, which is far quicker than maintaining it row by row; lookups wait on the table until it commits
 * (the drop holds an exclusive lock), and a failure anywhere rolls every step back, the old index included.
 */
export async function publishScanIndex(client: PoolClient, r: ScanRows, log: (s: string) => void = () => {}): Promise<void> {
  await client.query("begin");
  try {
    await publishScanIndexIn((text, params) => client.query(text, params), r, log);
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  }
}

/** The stamp a delta writes into the version: today, `YYYYMMDD`, UTC. */
export const deltaStamp = (now = new Date()): string => now.toISOString().slice(0, 10).replaceAll("-", "");

/** The version after a delta: the base the index was published under, plus `+d<stamp>` (never stacked). */
export const deltaVersion = (current: string, stamp: string): string => `${current.replace(/\+d\d{8}$/, "")}+d${stamp}`;

/**
 * Why these rows must not be appended to an index of this model and size, or null. The same guards as a full
 * publish (model, dimension, keys, unit length) with the floor moved from the delta to the index under it.
 */
export function scanDeltaRefusal(
  r: ScanRows & { dim: number; rows: number },
  index: { model: string; rows: number } | null,
): string | null {
  if (!index) return "the target holds no scan index to append to (scan_index_meta is empty)";
  if (index.model !== r.model) return `the target's index was made by ${index.model}, not ${r.model}: a new embedder is a full re-embed`;
  if (r.rows > MAX_DELTA_ROWS) return `${r.rows} rows is over the delta cap of ${MAX_DELTA_ROWS}: publish a full index`;
  if (index.rows < MIN_ROWS) return `the target's index holds ${index.rows} rows, under the floor of ${MIN_ROWS}: publish a full index first`;
  return scanRowsRefusal(r, 0);
}

/** `inserted` rows are new; `skipped` keys were already held and left alone; `replaced` held keys a repair rewrote. */
export type DeltaResult = { inserted: number; skipped: number; replaced: number; total: number; version: string };

/** The text both sides hash for one row: key, face and oracle id, so a key that landed under the wrong card fails. */
const keyLine = (sid: string, face: string, oracleId: string): string => `${sid} ${face} ${oracleId}`;

/**
 * The written rows' keys and oracle ids, as stored, against the ones sent: an md5 per chunk of `BATCH` rows (in key
 * order, `C` collation, so both sides sort alike), never one string over the whole table. The cosine check above is
 * about the fingerprint; this is about which card each row says it is.
 */
async function verifyKeyFigures(q: ScanQuery, r: ScanRows, sent: Map<string, number>, written: string[]): Promise<void> {
  written.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (let start = 0; start < written.length; start += BATCH) {
    const chunk = written.slice(start, start + BATCH);
    const ids: string[] = [];
    const faces: string[] = [];
    const lines: string[] = [];
    for (const k of chunk) {
      const [sid, face] = k.split(" ");
      ids.push(sid);
      faces.push(face);
      lines.push(keyLine(sid, face, r.keys[sent.get(k) as number][2]));
    }
    const want = createHash("md5").update(lines.join("\x1e")).digest("hex");
    const got = ((await q(
      `select md5(string_agg(scryfall_id::text || ' ' || face || ' ' || oracle_id::text, chr(30)
                             order by scryfall_id::text collate "C", face collate "C")) as md5
         from scan_index where (scryfall_id, face) in (select * from unnest($1::uuid[], $2::text[]))`,
      [ids, faces],
    )).rows[0] as { md5: string | null }).md5;
    if (got !== want) throw new Error(`delta verification failed: the keys and oracle ids of rows ${start} to ${start + chunk.length} differ from the ones sent`);
  }
}

/**
 * Appends `r`'s rows to the live index, inside a transaction the caller opened. The HNSW index stays (about a thousand
 * inserts into it take no exclusive lock, so lookups keep answering). A key the index already holds is left as it is,
 * or replaced when `repair` is set. The meta row's version moves to `<base>+d<stamp>` and its count to the table's.
 * Before it returns, every row it wrote is read back and compared with the fingerprint sent, and the table's count
 * must be the old count plus the rows that were new; `beforeCommit` runs last, and throwing from anything rolls it
 * all back.
 */
export async function publishScanIndexDeltaIn(
  q: ScanQuery,
  r: ScanRows,
  opts: { stamp?: string; repair?: boolean; log?: (s: string) => void; beforeCommit?: () => Promise<void> } = {},
): Promise<DeltaResult> {
  const log = opts.log ?? (() => {});
  await q(PUBLISH_LOCK_SQL);
  const meta = (await q("select version, model, rows from scan_index_meta where id = 1")).rows[0] as
    | { version: string; model: string; rows: number }
    | undefined;
  const [{ n: before }] = (await q("select count(*)::int as n from scan_index")).rows as { n: number }[];
  const refusal = scanDeltaRefusal({ ...r, dim: EMBED_DIM, rows: r.keys.length }, meta ? { model: meta.model, rows: before } : null);
  if (refusal || !meta) throw new Error(`delta refused: ${refusal}`);

  const [{ ok: indexed }] = (await q("select to_regclass('scan_index_embedding_idx') is not null as ok")).rows as { ok: boolean }[];
  if (!indexed) throw new Error("delta refused: the target has no HNSW index (scan_index_embedding_idx): publish a full index");

  const conflict = opts.repair ? "do update set oracle_id = excluded.oracle_id, embedding = excluded.embedding" : "do nothing";
  const written = new Set<string>();
  for (let start = 0; start < r.keys.length; start += BATCH) {
    const end = Math.min(r.keys.length, start + BATCH);
    const { values, params } = rowBatch(r, start, end);
    const out = (await q(
      `insert into scan_index (scryfall_id, face, oracle_id, embedding) values ${values}
       on conflict (scryfall_id, face) ${conflict} returning scryfall_id::text as s, face as f`,
      params,
    )).rows as { s: string; f: string }[];
    for (const row of out) written.add(`${row.s} ${row.f}`);
  }
  log(`  ${written.size} of ${r.keys.length} rows written, ${r.keys.length - written.size} already held`);

  // Read every written row back: the stored fingerprint must be the one sent for that key.
  const sent = new Map(r.keys.map(([sid, face], i) => [`${sid} ${face}`, i]));
  const ids: string[] = [];
  const faces: string[] = [];
  for (const k of written) {
    const [sid, face] = k.split(" ");
    ids.push(sid);
    faces.push(face);
  }
  const back = written.size
    ? (await q(
        `select scryfall_id::text as s, face as f, embedding::text as e from scan_index
         where (scryfall_id, face) in (select * from unnest($1::uuid[], $2::text[]))`,
        [ids, faces],
      )).rows as { s: string; f: string; e: string }[]
    : [];
  if (back.length !== written.size) throw new Error(`delta verification failed: wrote ${written.size} rows, read back ${back.length}`);
  const stored = new Float32Array(EMBED_DIM);
  for (const row of back) {
    const at = sent.get(`${row.s} ${row.f}`);
    if (at === undefined) throw new Error(`delta verification failed: read back ${row.s} ${row.f}, which was not sent`);
    parseHalfvec(row.e, stored, 0);
    let dot = 0;
    let norm = 0;
    for (let d = 0; d < EMBED_DIM; d++) {
      dot += stored[d] * r.vectors[at * EMBED_DIM + d];
      norm += stored[d] * stored[d];
    }
    if (!(dot / Math.sqrt(norm) >= READBACK_MIN_COSINE)) throw new Error(`delta verification failed: ${row.s} ${row.f} stored a different fingerprint`);
  }

  await verifyKeyFigures(q, r, sent, [...written]);

  const [{ n: after }] = (await q("select count(*)::int as n from scan_index")).rows as { n: number }[];
  if (after < before || after > before + written.size || (!opts.repair && after !== before + written.size)) {
    throw new Error(`delta verification failed: ${before} rows before, ${after} after, ${written.size} written`);
  }
  // A run that wrote nothing leaves the meta row as it was: a rerun on a later day is not a new version.
  const version = written.size === 0 ? meta.version : deltaVersion(meta.version, opts.stamp ?? deltaStamp());
  if (written.size > 0) await q("update scan_index_meta set version = $1, rows = $2, published_at = now() where id = 1", [version, after]);
  await (opts.beforeCommit ?? (async () => {}))();
  const inserted = after - before;
  return { inserted, skipped: r.keys.length - written.size, replaced: written.size - inserted, total: after, version };
}

/** `publishScanIndexDeltaIn` in a transaction of its own on `client`. */
export async function publishScanIndexDelta(
  client: PoolClient,
  r: ScanRows,
  opts: Parameters<typeof publishScanIndexDeltaIn>[2] = {},
): Promise<DeltaResult> {
  await client.query("begin");
  try {
    const out = await publishScanIndexDeltaIn((text, params) => client.query(text, params), r, opts);
    await client.query("commit");
    return out;
  } catch (err) {
    await client.query("rollback");
    throw err;
  }
}

/**
 * The index as one comparable figure: its row count and an md5 over every row's text in key order. The embedding's
 * text is its halfvec's, so a copy that wrote the same fp16 values reads the same figure on both sides.
 */
export const SCAN_FIGURE_SQL = `
  select count(*)::int as rows,
         md5(coalesce(string_agg(scryfall_id::text || ' ' || face || ' ' || oracle_id::text || ' ' || embedding::text,
                                 chr(30) order by scryfall_id, face), '')) as md5
  from scan_index`;

/** A halfvec's text form (`[0.1,-0.2,...]`) into `out` at `offset`. */
export function parseHalfvec(text: string, out: Float32Array, offset: number): void {
  const inner = text.trim().replace(/^\[|\]$/g, "");
  const parts = inner.split(",");
  if (parts.length !== EMBED_DIM) throw new Error(`a row holds ${parts.length} values, not ${EMBED_DIM}`);
  for (let d = 0; d < EMBED_DIM; d++) out[offset + d] = Number(parts[d]);
}
