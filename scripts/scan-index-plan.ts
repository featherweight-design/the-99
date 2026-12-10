// Names the images card scanning's server index lacks (plan `2026-10-16-card-scan.md`), so the embedder only
// fetches and embeds those:
//
//   DATABASE_URL=<url> pnpm db:scan-index:plan <catalog-fetch dir> <out dir>
//
// READ-ONLY. It reads the catalog (`cards`, `printings`), the index's keys (`scan_index`) and the day's Scryfall
// `default_cards` bulk from the catalog-fetch directory (for the facts the catalog does not keep: paper, oversized and
// image quality), and writes `<out dir>/plan.json`:
//
//   { version, planned, held, missing: [{ scryfallId, face, oracleId, url }] }
//
// `--tokens` adds token printings (`tokens` + `token_printings`) to the plan. Without it the plan is cards only; both
// legs of the daily workflow pass it, so a run that leaves it off asks the index for no token; the known-printing check below
// counts token printings either way, so an index that already holds token rows still passes it.
//
// The rule is `planScanKeys` (`scripts/lib/scan-plan.ts`), the research lab's gallery rule. An empty `missing` is
// the steady state between sets; the workflow stops there.
import "./lib/env.mjs";
import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { fetchedPath } from "../src/lib/catalog/fetch-dir";
import { MAX_DELTA_ROWS } from "./lib/scan-index";
import { catalogShortfall, missingScanKeys, planScanKeys, planTokenScanKeys, scanEligibility, type BulkImageFacts, type PlanOracle, type PlanPrinting, type PlanToken } from "./lib/scan-plan";

neonConfig.webSocketConstructor = ws;

/** Scryfall ids by what the bulk entry allows: `card` printings need a high-resolution scan (a lowres or placeholder image waits, and is picked up by the run after Scryfall replaces it), `token` printings also take a lowres one (`scanEligibility`). */
async function paperIds(file: string): Promise<{ card: Set<string>; token: Set<string> }> {
  const out = { card: new Set<string>(), token: new Set<string>() };
  const lines = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line) continue;
    const raw = JSON.parse(line) as BulkImageFacts & { id?: string };
    if (!raw.id) continue;
    const ok = scanEligibility(raw);
    if (ok.card) out.card.add(raw.id);
    if (ok.token) out.token.add(raw.id);
  }
  return out;
}

async function main(): Promise<number> {
  const [fetchDirArg, outDir] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const withTokens = process.argv.includes("--tokens");
  const url = process.env.DATABASE_URL;
  if (!fetchDirArg || !outDir || !url) {
    console.error("usage: DATABASE_URL=... db:scan-index:plan <catalog-fetch dir> <out dir>");
    return 2;
  }
  const { card: paper, token: tokenPaper } = await paperIds(fetchedPath(fetchDirArg, "bulk-default_cards.jsonl.gz"));
  if (paper.size < 50_000) {
    console.error(`refusing: the bulk names only ${paper.size} paper printings; the file is not the default_cards bulk.`);
    return 2;
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const oracles = (await pool.query(
      "select oracle_id as \"oracleId\", layout, image_uri as \"imageUri\" from cards",
    )).rows as PlanOracle[];
    const printings = (await pool.query(
      "select scryfall_id as \"scryfallId\", oracle_id as \"oracleId\", image_uri as \"imageUri\", back_image_uri as \"backImageUri\" from printings",
    )).rows as PlanPrinting[];
    const tokenPrintings = (await pool.query(
      "select scryfall_id as \"scryfallId\", token_oracle_id as \"oracleId\", image_uri as \"imageUri\", back_image_uri as \"backImageUri\" from token_printings",
    )).rows as PlanPrinting[];
    const tokenRows = withTokens ? (await pool.query("select oracle_id as \"oracleId\", layout from tokens")).rows as PlanToken[] : [];
    const meta = (await pool.query("select version from scan_index_meta where id = 1")).rows[0] as { version: string } | undefined;
    const held = new Set(
      ((await pool.query("select scryfall_id::text as s, face from scan_index")).rows as { s: string; face: string }[]).map((r) => `${r.s} ${r.face}`),
    );
    const planned = [...planScanKeys(oracles, printings, paper), ...planTokenScanKeys(tokenRows, tokenPrintings, tokenPaper)];
    const known = new Set([...printings, ...tokenPrintings].map((p) => p.scryfallId));
    const shortfall = catalogShortfall(known, held);
    if (shortfall) {
      console.error(`refusing: ${shortfall}. No plan written.`);
      return 2;
    }
    const allMissing = missingScanKeys(planned, held);
    // The publisher refuses a delta over MAX_DELTA_ROWS, so a larger gap is worked down one capped run at a time.
    const missing = allMissing.slice(0, MAX_DELTA_ROWS);
    // 64 rows the index already holds, with their images: the embedder re-embeds them and must land on the
    // stored vectors before it is trusted with a new one (a changed model, library or preprocessing fails here).
    const sample = missing.length === 0 ? [] : (await pool.query(
      `select case when s.face = 'back' then p.back_image_uri else p.image_uri end as url, s.embedding::text as vector
         from scan_index s join printings p on p.scryfall_id = s.scryfall_id
        where case when s.face = 'back' then p.back_image_uri else p.image_uri end is not null
        order by md5(s.scryfall_id::text || s.face || current_date::text) limit 64`,
    )).rows as { url: string; vector: string }[];
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "parity.json"), JSON.stringify(sample.map((r) => ({ url: r.url, vector: JSON.parse(r.vector) as number[] }))));
    writeFileSync(join(outDir, "plan.json"), JSON.stringify({ version: meta?.version ?? null, planned: planned.length, held: held.size, behind: allMissing.length, missing }));
    console.log(`index ${meta?.version ?? "(none)"}: ${held.size} rows held, ${planned.length} planned, ${allMissing.length} missing${allMissing.length > missing.length ? ` (this run takes ${missing.length})` : ""}`);
    return 0;
  } finally {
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
