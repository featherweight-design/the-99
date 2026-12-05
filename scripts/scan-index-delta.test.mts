import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { EMBED_DIM, SCAN_MODEL, vectorLiteral } from "../src/lib/card-scan/match";
import {
  MAX_DELTA_ROWS, MIN_ROWS, deltaStamp, deltaVersion, publishScanIndexDeltaIn, publishScanIndexIn, scanDeltaRefusal,
  type ScanRows,
} from "./lib/scan-index";

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const unit = (hot: number) => {
  const v = new Float32Array(EMBED_DIM);
  v[hot % EMBED_DIM] = 1;
  return v;
};
const delta = (n: number, from = 1_000_000, model = SCAN_MODEL): ScanRows & { dim: number; rows: number } => {
  const vectors = new Float32Array(n * EMBED_DIM);
  const keys: ScanRows["keys"] = [];
  for (let i = 0; i < n; i++) {
    vectors.set(unit(i), i * EMBED_DIM);
    keys.push([uuid(from + i), "front", uuid(9_000_000 + i)]);
  }
  return { version: "d", model, dim: EMBED_DIM, rows: n, keys, vectors };
};

/** An in-memory scan_index: just the statements the delta publisher sends. */
function fakeIndex(opts: { held?: number; model?: string; version?: string; indexed?: boolean; readBack?: (e: string) => string } = {}) {
  const table = new Map<string, string>();
  for (let i = 0; i < (opts.held ?? MIN_ROWS); i++) table.set(`${uuid(i + 1)} front`, i === 0 ? vectorLiteral(unit(0)) : "");
  const meta = { version: opts.version ?? "all-20261015", model: opts.model ?? SCAN_MODEL, rows: table.size };
  const oracles = new Map<string, string>();
  const log: string[] = [];
  const q = async (text: string, p: unknown[] = []) => {
    log.push(text.trim().split(/\s+/).slice(0, 3).join(" "));
    if (text.includes("pg_advisory_xact_lock")) return { rows: [] };
    if (text.includes("to_regclass")) return { rows: [{ ok: opts.indexed ?? true }] };
    if (text.startsWith("select version, model")) return { rows: [{ ...meta }] };
    if (text.startsWith("select count")) return { rows: [{ n: table.size }] };
    if (text.startsWith("insert into scan_index ")) {
      const repair = text.includes("do update");
      const out: { s: string; f: string }[] = [];
      for (let i = 0; i < p.length; i += 4) {
        const key = `${p[i]} ${p[i + 1]}`;
        if (table.has(key) && !repair) continue;
        table.set(key, p[i + 3] as string);
        oracles.set(key, p[i + 2] as string);
        out.push({ s: p[i] as string, f: p[i + 1] as string });
      }
      return { rows: out };
    }
    if (text.startsWith("select md5(string_agg")) {
      // The chunk's keys and oracle ids as stored, ordered like the query (`C` collation: plain string order).
      const ids = p[0] as string[];
      const faces = p[1] as string[];
      const lines = ids.map((s, i) => `${s} ${faces[i]} ${oracles.get(`${s} ${faces[i]}`)}`).sort();
      return { rows: [{ md5: createHash("md5").update(lines.join("\x1e")).digest("hex") }] };
    }
    if (text.includes("embedding::text")) {
      const ids = p[0] as string[];
      const faces = p[1] as string[];
      return { rows: ids.map((s, i) => ({ s, f: faces[i], e: (opts.readBack ?? ((e) => e))(table.get(`${s} ${faces[i]}`)!) })) };
    }
    if (text.startsWith("update scan_index_meta")) {
      meta.version = p[0] as string;
      meta.rows = p[1] as number;
      return { rows: [] };
    }
    throw new Error(`unexpected statement: ${text}`);
  };
  return { q, table, meta, log };
}

describe("scan index delta", () => {
  it("appends only new rows, keeps the existing ones, and moves the meta row", async () => {
    const f = fakeIndex();
    const out = await publishScanIndexDeltaIn(f.q, delta(50), { stamp: "20261205" });
    expect(out).toEqual({ inserted: 50, skipped: 0, replaced: 0, total: MIN_ROWS + 50, version: "all-20261015+d20261205" });
    expect(f.meta).toMatchObject({ rows: MIN_ROWS + 50, version: "all-20261015+d20261205", model: SCAN_MODEL });
    expect(f.log.some((l) => l.startsWith("delete") || l.startsWith("drop"))).toBe(false);
    expect(f.log[0]).toMatch(/^select pg_advisory_xact_lock/);
  });

  it("is idempotent: a second run over the same rows writes nothing and leaves the version alone", async () => {
    const f = fakeIndex();
    await publishScanIndexDeltaIn(f.q, delta(20), { stamp: "20261205" });
    const again = await publishScanIndexDeltaIn(f.q, delta(20), { stamp: "20261206" });
    expect(again).toMatchObject({ inserted: 0, skipped: 20, replaced: 0, total: MIN_ROWS + 20, version: "all-20261015+d20261205" });
    expect(f.meta.version).toBe("all-20261015+d20261205");
  });

  it("refuses a target without its HNSW index, writing nothing", async () => {
    const f = fakeIndex({ indexed: false });
    await expect(publishScanIndexDeltaIn(f.q, delta(5))).rejects.toThrow(/no HNSW index/);
    expect(f.log.some((l) => l.startsWith("insert"))).toBe(false);
  });

  it("refuses a read-back of a zero vector (NaN cosine)", async () => {
    const f = fakeIndex({ readBack: () => vectorLiteral(new Float32Array(EMBED_DIM)) });
    await expect(publishScanIndexDeltaIn(f.q, delta(3))).rejects.toThrow(/stored a different fingerprint/);
  });

  it("leaves a key the index holds as it is, and replaces it only under repair", async () => {
    const f = fakeIndex();
    const clash = delta(1, 1);
    const before = f.table.get(`${uuid(1)} front`);
    const kept = await publishScanIndexDeltaIn(f.q, { ...clash, vectors: unit(7) }, {});
    expect(kept.skipped).toBe(1);
    expect(f.table.get(`${uuid(1)} front`)).toBe(before);
    const fixed = await publishScanIndexDeltaIn(f.q, { ...clash, vectors: unit(7) }, { repair: true });
    expect(fixed).toMatchObject({ inserted: 0, skipped: 0, replaced: 1, total: MIN_ROWS });
    expect(f.table.get(`${uuid(1)} front`)).toBe(vectorLiteral(unit(7)));
  });

  it("refuses a different embedder, an index under the floor, a delta over the cap and no index at all", () => {
    const ok = { model: SCAN_MODEL, rows: MIN_ROWS };
    expect(scanDeltaRefusal(delta(3), ok)).toBeNull();
    expect(scanDeltaRefusal(delta(3), { ...ok, model: "other@1 fp32" })).toMatch(/full re-embed/);
    expect(scanDeltaRefusal(delta(3, 1, "other@1 fp32"), { ...ok, model: "other@1 fp32" })).toMatch(/model is other@1 fp32/);
    expect(scanDeltaRefusal(delta(3), { ...ok, rows: MIN_ROWS - 1 })).toMatch(/under the floor/);
    expect(scanDeltaRefusal({ ...delta(1), rows: MAX_DELTA_ROWS + 1 }, ok)).toMatch(/delta cap/);
    expect(scanDeltaRefusal(delta(3), null)).toMatch(/no scan index/);
  });

  it("refuses rows a full publish would: off unit length, a repeated key, a bad key", () => {
    const ok = { model: SCAN_MODEL, rows: MIN_ROWS };
    const skewed = delta(2);
    skewed.vectors[0] = 0.5;
    expect(scanDeltaRefusal(skewed, ok)).toMatch(/not unit length/);
    const twice = delta(2);
    twice.keys[1] = twice.keys[0];
    expect(scanDeltaRefusal(twice, ok)).toMatch(/repeats/);
    const bad = delta(2);
    bad.keys[0] = ["nope", "front", uuid(1)];
    expect(scanDeltaRefusal(bad, ok)).toMatch(/bad key/);
  });

  it("writes nothing when the target's index is another model", async () => {
    const f = fakeIndex({ model: "other@1 fp32" });
    await expect(publishScanIndexDeltaIn(f.q, delta(5))).rejects.toThrow(/delta refused/);
    expect(f.log.some((l) => l.startsWith("insert"))).toBe(false);
  });

  it("fails when a stored fingerprint is not the one sent, so the transaction rolls back", async () => {
    const f = fakeIndex({ readBack: () => vectorLiteral(unit(200)) });
    await expect(publishScanIndexDeltaIn(f.q, delta(5))).rejects.toThrow(/stored a different fingerprint/);
  });

  it("takes the same lock as a full publish", async () => {
    const seen: string[] = [];
    const q = async (text: string) => {
      seen.push(text);
      return { rows: text.startsWith("select count") ? [{ n: 1 }] : [] };
    };
    await publishScanIndexIn(q, { ...delta(1), version: "v" });
    expect(seen[0]).toContain("pg_advisory_xact_lock(hashtextextended('scan-index-publish'");
  });

  it("stamps the version once, never stacked", () => {
    expect(deltaVersion("all-20261015", "20261205")).toBe("all-20261015+d20261205");
    expect(deltaVersion("all-20261015+d20261205", "20261206")).toBe("all-20261015+d20261206");
    expect(deltaStamp(new Date("2026-12-05T23:59:59Z"))).toBe("20261205");
  });
});
