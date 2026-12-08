import type { Finish } from "./key";

/**
 * The collection export file (design handoff `collection_export`): one row per holding, cards then tokens, in the
 * columns the upload parser (`src/lib/manabox/parse.ts`) reads back, so the file re-uploaded in Replace mode gives
 * the same counts (`export-csv.test.ts` proves it). Pure: no database, no request.
 *
 * Format: UTF-8 with a byte-order mark (Excel reads accents), CRLF line ends, RFC 4180 quoting. The parser splits
 * the text by line before it splits a line by comma, so a field never holds a line break: a name's is folded to a
 * space.
 */

export const EXPORT_HEADER = ["Type", "Name", "Set code", "Collector number", "Quantity", "Foil", "Condition", "Scryfall ID"] as const;

/** The parser refuses a quantity above this (`parseCollectionCsv`), so a larger hand count is written as several rows. */
export const MAX_ROW_QUANTITY = 10_000;

export const BOM = "﻿";
export const EOL = "\r\n";

export type ExportRow = {
  type: "Card" | "Token";
  name: string;
  /** Any case: written in capitals, as the player's upload printed them; the parser lowercases it. */
  setCode: string;
  collectorNumber: string;
  quantity: number;
  finish: Finish;
  /** Only when the upload carried one. */
  condition: string | null;
  /** The printing. Required on a token row (the matcher finds a token by its printing id alone). */
  scryfallId: string | null;
};

const FOIL_WORD: Record<Finish, string> = { nonfoil: "normal", foil: "foil", etched: "etched" };

/** RFC 4180: quote a field holding a comma, a quote or a line break, doubling its quotes. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * A spreadsheet runs a cell that starts with one of these as a formula. The condition, set code and collector number
 * are text from the player's own upload file (only trimmed on the way in), so each is defanged with a leading quote.
 * A card name is not (`+2 Mace` is a card; names come from the catalog), and the Scryfall id column is a uuid.
 */
const FORMULA_START = /^[=+\-@\t\r]/;
/** Collector numbers such as `-1` are not real, but `★` and `1a` are: only the unambiguous starts are defanged there. */
const FORMULA_START_CODE = /^[=+@\t\r]/;

const defang = (value: string, start: RegExp) => (start.test(value) ? `'${value}` : value);

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ");
}

/** The rows a holding is written as: its quantity in pieces of at most `MAX_ROW_QUANTITY`; none when it is below 1. */
function pieces(quantity: number): number[] {
  if (!Number.isInteger(quantity) || quantity < 1) return [];
  const out: number[] = [];
  for (let left = quantity; left > 0; left -= MAX_ROW_QUANTITY) out.push(Math.min(left, MAX_ROW_QUANTITY));
  return out;
}

/** The file's first bytes: the byte-order mark and the header line. */
export function exportHead(): string {
  return BOM + EXPORT_HEADER.join(",") + EOL;
}

/** Lines for `rows`, each ending in CRLF. A holding of 0 writes nothing. */
export function exportLines(rows: readonly ExportRow[]): string {
  let out = "";
  for (const r of rows) {
    const condition = r.condition === null ? "" : oneLine(defang(r.condition, FORMULA_START));
    for (const quantity of pieces(r.quantity)) {
      out += [
        r.type,
        csvField(oneLine(r.name)),
        csvField(defang(r.setCode.toUpperCase(), FORMULA_START_CODE)),
        csvField(defang(oneLine(r.collectorNumber), FORMULA_START_CODE)),
        String(quantity),
        FOIL_WORD[r.finish],
        csvField(condition),
        r.scryfallId ?? "",
      ].join(",") + EOL;
    }
  }
  return out;
}

/** The whole file as one string (tests and small collections; the route streams `exportHead` and `exportLines`). */
export function buildExport(rows: readonly ExportRow[]): string {
  return exportHead() + exportLines(rows);
}
