/**
 * Flexible CSV parser (READINESS #1).
 * Covers ManaBox, Moxfield, Archidekt, Deckbox, and plain "Name,Qty" exports, and reads the TCGplayer, Dragon Shield
 * and Delver Lens layouts (`parse-other-apps.test.ts`: those layouts are unconfirmed against a real export).
 * Header match is case-insensitive; only Name + Quantity are required. Cells split on a comma, a semicolon or a tab.
 *
 * Row.line is the 1-based line number in the source CSV (header is line 1),
 * so errors and unmatched rows can point the user back at the file (READINESS #2).
 */
import type { Finish } from "../collection/key";

export type CollectionRow = {
  name: string;
  /** Lowercased at parse time — Scryfall's codes are lowercase and the printings join is exact. */
  setCode: string;
  /** "" when the export has no collector-number column, matching the column default. */
  collectorNumber: string;
  quantity: number;
  scryfallId: string | null;
  finish: Finish;
  condition: string | null;
  line: number;
};
export type ParseError = { line: number; raw: string; reason: string };

const NAME_HEADERS = ["name", "card name", "card"];
const QUANTITY_HEADERS = ["quantity", "count", "qty"];
// "set code" first: ManaBox ships both `Set code` and `Set name`, and findHeaderIndex
// returns the first candidate that exists, so the code column must be tried first.
const SET_HEADERS = ["set code", "edition code", "set", "edition"];
const COLLECTOR_NUMBER_HEADERS = ["collector number", "collector no", "number", "cn"];
// "printing": Dragon Shield and TCGplayer name the foil column that, with Normal / Foil values.
const FOIL_HEADERS = ["foil", "finish", "printing"];
const CONDITION_HEADERS = ["condition"];
const SCRYFALL_HEADERS = ["scryfall id"];
/**
 * What ManaBox calls the place a row sits in: `binder`, `deck` or `list`. Only its whole-collection export carries the
 * column; one binder's or one list's own export does not. ManaBox files owned cards in binders and decks, and a list
 * tracks cards the player may not own (a wishlist), often the same copies a binder already holds.
 */
const PLACE_TYPE_HEADERS = ["binder type"];

/**
 * Foil/Finish column values → Scryfall's finish vocabulary. ManaBox emits normal/foil/etched;
 * the other supported exports emit true/false, 1/0, or nothing at all. ANY unrecognized value
 * falls back to "nonfoil", which keeps the Moxfield / Archidekt / Deckbox / bare "Name,Qty"
 * exports importing.
 *
 * This inverts the old boolean, which allowlisted the NON-foil values and so called anything
 * else foil — including "0". Every truthy spelling therefore has to be listed here explicitly
 * or a CSV that encodes the column as 1/0 silently loses its foils.
 */
const FINISH_VALUES = new Map<string, Finish>([
  ["foil", "foil"],
  ["true", "foil"],
  ["yes", "foil"],
  ["1", "foil"],
  ["etched", "etched"],
  ["foil etched", "etched"],
  ["etched foil", "etched"],
  ["holofoil", "foil"],
]);

/**
 * The exact map first, then the word: Dragon Shield's Printing column carries Rainbow Foil, Double Rainbow Foil, Gilded
 * Foil, Surge Foil and Step and Compleat Foil beside Foil and Etched Foil, and the next treatment it invents will end in
 * "foil" too. Any value containing "etched" is etched, any other containing "foil" is foil, and "nonfoil" / "non-foil" /
 * "non foil" / "not foil" stay nonfoil, which the word test would otherwise take for foil.
 */
export function parseFinish(raw: string): Finish {
  const value = raw.trim().toLowerCase();
  const exact = FINISH_VALUES.get(value);
  if (exact) return exact;
  if (/\b(?:non|not)[- ]?foil\b/.test(value)) return "nonfoil";
  if (value.includes("etched")) return "etched";
  return value.includes("foil") ? "foil" : "nonfoil";
}

/** What a file's cells are split on. Excel writes ";" where the comma is the decimal mark, and "Unicode Text" writes tabs. */
type Separator = "," | ";" | "\t";

function splitCsvLine(line: string, separator: Separator): string[] {
  const out: string[] = [];
  let cur = "", inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === separator) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Excel's separator declaration. Dragon Shield (and Sorted, its successor) write it QUOTED, `"sep=,"`, so a real export
 * of theirs never matched the bare form; both are taken.
 */
const SEP_LINE = /^ *(?:"sep=."|sep=.) *$/i;

/**
 * The index of the header line. Excel's `sep=,` declaration, which some
 * exports (Dragon Shield) write above the header, is skipped: reading it as the header would report "header missing
 * Name column" for a file that is fine. Row.line still counts from the file's first line, so it points back at the file.
 */
function headerLineIndex(lines: string[]): number {
  return lines.length > 1 && SEP_LINE.test(lines[0]) ? 1 : 0;
}

/** The text's lines, with a leading byte-order mark dropped so it never rides into a header or an error's raw line. */
function linesOf(csvText: string): string[] {
  return csvText.replace(/^\uFEFF/, "").split(/\r?\n/);
}

/**
 * What the file is split on, read off its header alone: the separator whose split names both required columns, else the one
 * that names either, else the comma. The header decides rather than a count of characters, because a card name carries
 * commas, and rather than the `sep=` line, which a re-saved file can keep while its rows change.
 */
function separatorOf(header: string): Separator {
  const named = (s: Separator) => {
    const cells = splitCsvLine(header, s);
    return Number(findHeaderIndex(cells, NAME_HEADERS) !== -1) + Number(findHeaderIndex(cells, QUANTITY_HEADERS) !== -1);
  };
  let best: Separator = ",";
  for (const s of [";", "\t"] as const) if (named(s) > named(best)) best = s;
  return best;
}

/**
 * Whether a line leaves a quoted cell open, so the cell runs on into the next line. A quote inside an unquoted cell opens
 * nothing. `null` when `open` came in and the quote that ends it has more text after it: a cell ends at a separator or at
 * the line's end, so that quote opens a cell of its own (a quoted name on a later row) and the one before it was a stray.
 */
function leavesQuoteOpen(line: string, separator: Separator, open: boolean): boolean | null {
  let inQuotes = open;
  let carried = open;
  let atStart = !open;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') i++;
      else if (ch === '"') {
        if (carried && i + 1 < line.length && line[i + 1] !== separator) return null;
        inQuotes = false;
        carried = false;
      }
    } else if (ch === '"' && atStart) inQuotes = true;
    atStart = !inQuotes && ch === separator;
  }
  return inQuotes;
}

/** How many lines one quoted cell may run over. Past it the quote is taken for a stray one, and the line stands alone. */
const MAX_CELL_LINES = 50;

/**
 * The record starting at line `i`: a note with a line break in it is one quoted cell over several lines, and read line by
 * line its later lines look like cards of their own. A quote that never closes nearby is a stray one in a hand-edited file,
 * so that line is read alone, and the rows after it are read as their own.
 */
function recordAt(lines: string[], i: number, separator: Separator): { text: string; next: number } {
  let open = leavesQuoteOpen(lines[i], separator, false);
  if (!open) return { text: lines[i], next: i + 1 };
  const end = Math.min(lines.length, i + MAX_CELL_LINES);
  for (let j = i + 1; j < end; j++) {
    open = leavesQuoteOpen(lines[j], separator, true);
    if (open === null) break;
    if (!open) return { text: lines.slice(i, j + 1).join("\n"), next: j + 1 };
  }
  return { text: lines[i], next: i + 1 };
}

function findHeaderIndex(header: string[], candidates: string[]): number {
  const lower = header.map((h) => h.trim().toLowerCase());
  for (const c of candidates) {
    const i = lower.indexOf(c);
    if (i !== -1) return i;
  }
  return -1;
}

/**
 * True when `csvText`'s first line is a header row — comma-split into more
 * than one cell — carrying a recognized Name or Quantity column. Read the
 * same way `parseCollectionCsv` reads its own header: literally line 0 (line 1
 * past a `sep=,` line), never the first non-blank line, so a text this accepts is a text
 * `parseCollectionCsv` will read the header off correctly too.
 *
 * EITHER column, not both: a header missing just one — "Name,Amount" with no
 * recognized Quantity header — still has to reach `parseCollectionCsv` so
 * its own "header missing Quantity column" error surfaces, rather than
 * falling through to the paste parser and reporting the generic "none of
 * these lines matched a card" instead. Multi-cell is what keeps a plain
 * decklist line out: "1 Sol Ring" is one cell with no comma at all, and even
 * a card name that contains one — "1 Kiki-Jiki, Mirror Breaker" — splits
 * into cells that match neither candidate list.
 */
export function looksLikeCsv(csvText: string): boolean {
  const lines = linesOf(csvText);
  if (lines.every((l) => l.trim() === "")) return false;
  const { header } = readHeader(lines);
  if (header.length < 2) return false;
  return findHeaderIndex(header, NAME_HEADERS) !== -1 || findHeaderIndex(header, QUANTITY_HEADERS) !== -1;
}

/** The apps whose export a header can name, by the id their guide in `collection-sources.ts` carries. */
export type SourceId = "manabox" | "tcgplayer" | "dragonshield" | "delver";

/**
 * Which app wrote `csvText`, read off its header by columns only that app's export carries (each seen in a real file:
 * `parse-other-apps.test.ts`), or null when the header names none. Moxfield, Archidekt and Deckbox share their columns
 * with each other and with plain exports, so none is named. Used only to pick the guide an upload error opens.
 */
export function detectSource(csvText: string): SourceId | null {
  const lines = linesOf(csvText);
  if (lines.every((l) => l.trim() === "")) return null;
  const cells = new Set(readHeader(lines).header.map((h) => h.trim().toLowerCase()));
  if (cells.has("manabox id")) return "manabox";
  if (cells.has("folder name") && cells.has("card name")) return "dragonshield";
  if (cells.has("simple name")) return "tcgplayer";
  if (cells.has("acquired price") || cells.has("tcgplayer product id")) return "delver";
  return null;
}

/** The header row as both readers take it: where it is, its cells, and where the two required columns sit (-1 when absent). */
function readHeader(lines: string[]) {
  const headerAt = headerLineIndex(lines);
  const separator = separatorOf(lines[headerAt]);
  const header = splitCsvLine(lines[headerAt], separator);
  return { headerAt, separator, header, nameIdx: findHeaderIndex(header, NAME_HEADERS), qtyIdx: findHeaderIndex(header, QUANTITY_HEADERS) };
}

/**
 * Which required column `csvText`'s header lacks, read by the same `readHeader` as `parseCollectionCsv` (Name first, then
 * Quantity), or null when both are there, the text is blank, or the text ends before its header does (a `sep=` line alone).
 * The upload's own pre-check (public landing PR 7b): it names the column before a file is sent, so the reader gets the new
 * error without a preview row being written. The parser stays the authority.
 */
export function missingRequiredColumn(csvText: string): "Name" | "Quantity" | null {
  const lines = linesOf(csvText);
  if (lines.every((l) => l.trim() === "")) return null;
  if (lines.length < 2 && SEP_LINE.test(lines[0])) return null;
  const { nameIdx, qtyIdx } = readHeader(lines);
  if (nameIdx === -1) return "Name";
  return qtyIdx === -1 ? "Quantity" : null;
}

/**
 * Reads a collection export. ManaBox `list` rows, readable or not, are left out: counting them as cards would call a
 * wishlist owned. `listCards` is the copies they held, an unreadable row counted as one, so it is 0 only when no list was
 * left out. When no other row can be read, the lists are read instead: that player keeps their cards in lists, and an
 * upload with no cards would only fail. A deck import passes `keepLists`, because what a player pastes as a deck is the
 * deck, owned or not.
 */
export function parseCollectionCsv(
  csvText: string,
  { keepLists = false }: { keepLists?: boolean } = {},
): { rows: CollectionRow[]; errors: ParseError[]; listCards: number } {
  const lines = linesOf(csvText);
  if (lines.every((l) => l.trim() === "")) {
    return { rows: [], errors: [{ line: 1, raw: "", reason: "empty file" }], listCards: 0 };
  }

  const { headerAt, separator, header, nameIdx, qtyIdx } = readHeader(lines);
  if (nameIdx === -1) {
    return { rows: [], errors: [{ line: headerAt + 1, raw: lines[headerAt], reason: "header missing Name column" }], listCards: 0 };
  }
  if (qtyIdx === -1) {
    return { rows: [], errors: [{ line: headerAt + 1, raw: lines[headerAt], reason: "header missing Quantity column" }], listCards: 0 };
  }
  const setIdx = findHeaderIndex(header, SET_HEADERS);
  // Dragon Shield and TCGplayer call it "Card Number", beside a Set CODE column. Deckbox uses the same header beside an
  // Edition NAME, which the set fallback would read as a code, so the alias is taken only when a code column exists.
  const hasSetCode = findHeaderIndex(header, ["set code", "edition code"]) !== -1;
  const collectorIdx = findHeaderIndex(header, hasSetCode ? [...COLLECTOR_NUMBER_HEADERS, "card number"] : COLLECTOR_NUMBER_HEADERS);
  const foilIdx = findHeaderIndex(header, FOIL_HEADERS);
  const conditionIdx = findHeaderIndex(header, CONDITION_HEADERS);
  const scryfallIdx = findHeaderIndex(header, SCRYFALL_HEADERS);
  const placeTypeIdx = findHeaderIndex(header, PLACE_TYPE_HEADERS);

  const held = { rows: [] as CollectionRow[], errors: [] as ParseError[] };
  const listed = { rows: [] as CollectionRow[], errors: [] as ParseError[] };
  for (let i = headerAt + 1, next = i; i < lines.length; i = next) {
    const record = recordAt(lines, i, separator);
    next = record.next;
    if (record.text.trim() === "") continue;
    const cols = splitCsvLine(record.text, separator);
    const isList = !keepLists && placeTypeIdx !== -1 && (cols[placeTypeIdx] ?? "").trim().toLowerCase() === "list";
    const { rows, errors } = isList ? listed : held;
    // A row is only fatal if it can't reach the required columns.
    const requiredMax = Math.max(nameIdx, qtyIdx);
    if (cols.length <= requiredMax) {
      errors.push({ line: i + 1, raw: record.text, reason: `expected at least ${requiredMax + 1} columns, got ${cols.length}` });
      continue;
    }
    const quantity = Number(cols[qtyIdx]);
    // Cap matches parsePasteList's MAX_QUANTITY — collection_items.quantity is a PG integer.
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) {
      errors.push({ line: i + 1, raw: record.text, reason: `invalid quantity "${cols[qtyIdx]}"` });
      continue;
    }
    const name = cols[nameIdx].trim();
    if (name === "") {
      errors.push({ line: i + 1, raw: record.text, reason: "missing card name" });
      continue;
    }
    rows.push({
      name,
      // Lowercased on write (§3.3): ManaBox stores set codes raw and UPPERCASE while Scryfall's
      // are lowercase, so the printings join would match zero rows without this.
      setCode: setIdx !== -1 ? (cols[setIdx] ?? "").trim().toLowerCase() : "",
      collectorNumber: collectorIdx !== -1 ? (cols[collectorIdx] ?? "").trim() : "",
      quantity,
      scryfallId: scryfallIdx !== -1 ? ((cols[scryfallIdx] ?? "").trim() || null) : null,
      finish: parseFinish(foilIdx !== -1 ? (cols[foilIdx] ?? "") : ""),
      condition: conditionIdx !== -1 ? ((cols[conditionIdx] ?? "").trim() || null) : null,
      line: i + 1,
    });
  }
  if (held.rows.length === 0) {
    return { rows: listed.rows, errors: [...held.errors, ...listed.errors].sort((a, b) => a.line - b.line), listCards: 0 };
  }
  return { ...held, listCards: listed.rows.reduce((n, r) => n + r.quantity, listed.errors.length) };
}

