import type { CollectionRow, ParseError } from "./parse";
import { sectionHeaderOf } from "./section-headers";

/**
 * Parse a plain-text paste list.
 * Supported line shapes (all trimmed, blank lines ignored):
 *   "3 Sol Ring"
 *   "3x Sol Ring"
 *   "Sol Ring"          → quantity 1
 *   "1 Sol Ring (LTC) 284 *F*" → set LTC, collector number 284, foil
 * The trailing printing identity is the text export ManaBox and Moxfield write:
 * a set code in round brackets, an optional collector number, and optional
 * `*F*` / `*E*` (foil / etched) flags; Archidekt adds the card's categories (`stripTags`). Without reading it, the whole tail stays
 * glued to the name and every such line comes back unmatched.
 * A leading integer <= 0, a quantity above MAX_QUANTITY, or an empty name
 * after quantity strip → ParseError. Row.line is the 1-based input line
 * (blank lines still count toward the index so the number matches the paste).
 */
const MAX_QUANTITY = 10_000;

// The printing identity a line names, `(SET) CN`. Read here for both callers: a collection row
// keeps its printing, and the deck import (src/lib/decks/import.ts) leaves the printing on the
// line for this parser, so a printing the player holds can become the deck's pick.
const ANNOTATION_RE = /\s+\*([A-Za-z]+)\*$/;
// The collector number takes any run without whitespace or brackets: the catalog's own forms include
// `a1_2007` and `123★`, and an export names whatever the catalog holds.
// Set codes run 2 to 8 characters, the range a deck pick accepts, so every printing an export
// names parses back.
const SET_CODE_RE = /\s+\(([A-Za-z0-9]{2,8})\)(?:\s+([^\s()]+))?$/;

// What Archidekt's text export writes after the printing: the card's categories, `[Ramp]` or `[Commander{top}]`, and
// its color label, `^Have,#rrggbb^`. No card name holds a square bracket or a caret.
const TAG_RE = /\s+(?:\[([^\]]*)\]|\^[^^]*\^)$/;

type TaggedBoard = "commander" | "sideboard" | "maybeboard";

/**
 * One category as a board: the whole word, `{top}`-style flags allowed, so a player's own `[Commander Protection]` is
 * only a category. `{noDeck}` is Archidekt's word for a card outside the deck, whatever the category is called.
 */
function boardOf(category: string): TaggedBoard | null {
  const name = category.replace(/\{[^}]*\}/g, "").trim();
  if (/^side ?board$/i.test(name)) return "sideboard";
  if (/^maybe ?board$/i.test(name) || /\{noDeck\}/i.test(category)) return "maybeboard";
  return /^commander$/i.test(name) ? "commander" : null;
}

/** The line without its trailing tags, and the board they put it on (null when they name none). */
export function stripTags(text: string): { rest: string; board: TaggedBoard | null } {
  let rest = text;
  let board: TaggedBoard | null = null;
  for (let m = TAG_RE.exec(rest); m && m.index > 0; m = TAG_RE.exec(rest)) {
    rest = rest.slice(0, m.index);
    for (const category of (m[1] ?? "").split(",")) board ??= boardOf(category);
  }
  return { rest, board };
}

function splitPrinting(text: string): Pick<CollectionRow, "name" | "setCode" | "collectorNumber" | "finish"> {
  let { rest } = stripTags(text);
  let finish: CollectionRow["finish"] = "nonfoil";
  for (let m = ANNOTATION_RE.exec(rest); m; m = ANNOTATION_RE.exec(rest)) {
    const flag = m[1].toUpperCase();
    if (flag === "F") finish = "foil";
    else if (flag === "E") finish = "etched";
    rest = rest.slice(0, m.index);
  }
  const set = SET_CODE_RE.exec(` ${rest}`);
  if (!set) return { name: rest.trim(), setCode: "", collectorNumber: "", finish };
  return { name: rest.slice(0, Math.max(0, set.index - 1)).trim(), setCode: set[1].toLowerCase(), collectorNumber: set[2] ?? "", finish };
}

export function parsePasteList(text: string): { rows: CollectionRow[]; errors: ParseError[] } {
  const lines = text.split(/\r?\n/);
  const rows: CollectionRow[] = [];
  const errors: ParseError[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (trimmed === "") continue;
    // A section header (`Commander`, `Deck (99)`, `Creatures (30)`) names no card. Only the header
    // line goes: what follows a `Sideboard` is the deck import's to exclude, and in a collection
    // paste those copies are still owned.
    if (sectionHeaderOf(trimmed)) continue;

    const m = /^([+-]?\d+)\s*[xX]?\s+(.+)$/.exec(trimmed);
    let quantity: number;
    let name: string;
    if (m) {
      quantity = Number(m[1]);
      name = m[2].trim();
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
        errors.push({ line: i + 1, raw, reason: `invalid quantity "${m[1]}"` });
        continue;
      }
    } else if (/^[+-]?\d+[xX]?$/.test(trimmed)) {
      errors.push({ line: i + 1, raw, reason: "missing card name" });
      continue;
    } else {
      quantity = 1;
      name = trimmed;
    }

    // Checked after the printing comes off, so a line that is only a printing
    // ("1 (ECL) 331") is a missing name, not a row with an empty one.
    const printing = splitPrinting(name);
    if (printing.name === "") {
      errors.push({ line: i + 1, raw, reason: "missing card name" });
      continue;
    }
    rows.push({
      // A bare line carries no printing identity, so set, collector number and
      // finish fall back to the collection_items column defaults and it keys as
      // it always has.
      ...printing,
      quantity,
      scryfallId: null,
      condition: null,
      line: i + 1,
    });
  }

  return { rows, errors };
}
