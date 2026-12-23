/**
 * Downloads Scryfall's mana symbols into `public/mana/` and writes the manifest
 * the renderer checks before reaching for one. Touches no database and needs no
 * secrets.
 *
 * The five WUBRG files already committed there came from the same place — the
 * filter chassis draws them — so this is that set extended to every symbol a
 * mana cost can contain: generics, X/Y/Z, colorless, snow, the hybrids, the
 * twobrids and the Phyrexians.
 *
 * The `appears_in_mana_costs` symbols are taken, and `RULES_SYMBOLS`: tap and
 * untap, which no cost holds but rules text does (`OracleText`). Scryfall's
 * symbology also carries energy, loyalty and the rest, which stay as written,
 * and a file nothing renders is a file nobody maintains.
 *
 * The manifest exists because Scryfall's list GROWS. A set introducing a new
 * symbol lands in the weekly catalog refresh, while these assets only move when
 * someone runs this script — so the renderer has to be able to tell a symbol it
 * has art for from one it does not, and fall back rather than draw a blank box.
 * Re-run after a set with a new symbol:
 *
 *   pnpm fetch:mana
 *
 * The life tracker's counters use four official symbols that no cost can contain (energy, tickets, the Phyrexian
 * glyph for poison, the Lord of the Rings set symbol for The Ring). They are a fixed list, written to
 * `public/tracker/` and NOT into the cost sprite or manifest above, so `pnpm fetch:mana tracker` fetches only them
 * (no sprite rebuild, no cost symbols touched) and a plain `pnpm fetch:mana` fetches both.
 */
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { writeManaSprite } from "./build-mana-sprite";
import { isManaSpriteFile } from "../src/lib/cards/mana-sprite";

import { manaSymbolSlug } from "../src/lib/cards/mana-symbols";
import { SCRYFALL_HEADERS } from "../src/lib/scryfall/http";

const SYMBOLOGY = "https://api.scryfall.com/symbology";
const OUT_DIR = "public/mana";
const MANIFEST = "src/lib/cards/mana-symbol-slugs.ts";

type CardSymbol = { symbol: string; svg_uri: string; appears_in_mana_costs: boolean };

/** Symbols no cost holds that rules text draws (`OracleText`). */
const RULES_SYMBOLS: ReadonlySet<string> = new Set(["{T}", "{Q}"]);

/** Tracker counter art: file name, and where Scryfall keeps it (`symbol` is a symbology entry, `set` a set icon). */
const TRACKER_SYMBOLS = [
  { file: "energy", symbol: "{E}" },
  { file: "tickets", symbol: "{TK}" },
  { file: "phyrexian", symbol: "{H}" },
  { file: "ring", set: "ltr" },
] as const;
const TRACKER_DIR = "public/tracker";

async function fetchSymbology(): Promise<CardSymbol[]> {
  const res = await fetch(SYMBOLOGY, { headers: SCRYFALL_HEADERS });
  if (!res.ok) throw new Error(`Symbology ${res.status} ${res.statusText}`);
  return ((await res.json()) as { data: CardSymbol[] }).data;
}

async function fetchTrackerSymbols(data: CardSymbol[]): Promise<void> {
  await mkdir(TRACKER_DIR, { recursive: true });
  for (const entry of TRACKER_SYMBOLS) {
    let uri: string | undefined;
    if ("symbol" in entry) uri = data.find((s) => s.symbol === entry.symbol)?.svg_uri;
    else {
      const set = await fetch(`https://api.scryfall.com/sets/${entry.set}`, { headers: SCRYFALL_HEADERS });
      if (!set.ok) throw new Error(`Set ${entry.set} ${set.status} ${set.statusText}`);
      uri = ((await set.json()) as { icon_svg_uri?: string }).icon_svg_uri;
    }
    if (!uri) throw new Error(`${entry.file}: Scryfall no longer lists it`);
    const svg = await fetch(uri, { headers: { "User-Agent": SCRYFALL_HEADERS["User-Agent"] } });
    if (!svg.ok) throw new Error(`${entry.file}: ${svg.status} ${svg.statusText}`);
    const body = await svg.text();
    if (!body.includes("<svg")) throw new Error(`${entry.file}: not an SVG`);
    await writeFile(`${TRACKER_DIR}/${entry.file}.svg`, body);
  }
  console.log(`Wrote ${TRACKER_SYMBOLS.length} tracker symbols to ${TRACKER_DIR}/.`);
}

async function main(): Promise<void> {
  const only = process.argv[2];
  if (only === "tracker") return fetchTrackerSymbols(await fetchSymbology());
  if (only !== undefined) throw new Error(`Unknown argument "${only}": pass "tracker" or nothing`);
  const data = await fetchSymbology();
  const symbols = data.filter((s) => s.appears_in_mana_costs || RULES_SYMBOLS.has(s.symbol));
  if (symbols.length < 50) {
    throw new Error(`Read ${symbols.length} cost symbols, expected at least 50 — shape changed?`);
  }

  const slugs: string[] = [];
  for (const symbol of symbols) {
    const slug = manaSymbolSlug(symbol.symbol.replace(/[{}]/g, ""));
    // Scryfall names its own files the way `manaSymbolSlug` does, so a slug that
    // does not match the remote basename means the two have drifted and the
    // renderer would ask for a file this script never wrote.
    const remote = symbol.svg_uri.split("/").pop()?.replace(/\.svg$/, "");
    if (slug !== remote) throw new Error(`${symbol.symbol}: slug ${slug} but Scryfall says ${remote}`);

    const svg = await fetch(symbol.svg_uri, { headers: { "User-Agent": SCRYFALL_HEADERS["User-Agent"] } });
    if (!svg.ok) throw new Error(`${symbol.symbol}: ${svg.status} ${svg.statusText}`);
    const body = await svg.text();
    if (!body.includes("<svg")) throw new Error(`${symbol.symbol}: not an SVG`);
    await writeFile(`${OUT_DIR}/${slug}.svg`, body);
    slugs.push(slug);
  }

  slugs.sort();
  // A symbol Scryfall dropped, or no longer prints in a cost, leaves its old file behind. The sheet
  // is built from the files on disk, so a stale one would add a cell the manifest does not hold and
  // shift every pip after it onto its neighbour's symbol. Removed here, before the sheet is built.
  const current = new Set(slugs);
  for (const file of await readdir(OUT_DIR)) {
    if (!file.endsWith(".svg") || isManaSpriteFile(file)) continue;
    if (!current.has(file.slice(0, -4))) {
      await unlink(`${OUT_DIR}/${file}`);
      console.log(`Removed ${OUT_DIR}/${file}: no longer a symbol the app draws.`);
    }
  }
  await writeFile(
    MANIFEST,
    [
      "// Generated by `pnpm fetch:mana`. Do not edit by hand.",
      "//",
      "// One slug per file in `public/mana/`. A symbol absent from this set has no",
      "// art committed, and the renderer draws its colored pip instead.",
      "",
      "export const MANA_SYMBOL_SLUGS: ReadonlySet<string> = new Set([",
      ...slugs.map((s) => `  ${JSON.stringify(s)},`),
      "]);",
      "",
    ].join("\n"),
  );

  console.log(`Wrote ${slugs.length} symbols to ${OUT_DIR}/ and ${MANIFEST}.`);
  // The one file the app actually loads, rebuilt from the files just written.
  console.log(`Rebuilt the sprite from ${await writeManaSprite()} symbols.`);
  await fetchTrackerSymbols(data);
}

main().catch((err) => { console.error(err); process.exit(1); });
