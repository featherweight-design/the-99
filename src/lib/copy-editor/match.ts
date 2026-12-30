// Finds the copy rows a piece of visible text could be. Pure: the overlay hands it an element's text and the rows from
// `/api/copy-edit/rows`, and gets the keys back. Text with no match is not copy the editor knows (data such as a card or
// theme name) and is left alone, never outlined.
import type { EditorRow } from "./rows";
import { isProse, paragraphsOf } from "./validate";

export type Match = { row: EditorRow; how: "exact" | "pattern" };

/** A pattern needs this many fixed LETTERS, or `{n}` and `{name}` would match every line on the page. */
const MIN_LITERAL = 3;

/** Text longer than this fits a pattern only when the pattern's own words are most of it: "{n} cards in {where}" must not claim a paragraph. */
const LONG_TEXT = 240;

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/** The fixed text around a template's fill-ins: "Add {n} cards" is ["Add ", " cards"]. */
const piecesOf = (text: string) => text.split(/\{[^{}]+\}/);

/**
 * What each fill-in reads when the text is this template, or null when it is not: every fixed piece in order, at least one
 * character between two, the first and last at the ends. One pass with no backtracking, so a paragraph costs no more than a label.
 */
function capture(pieces: readonly string[], text: string): string[] | null {
  const last = pieces.length - 1;
  if (!text.startsWith(pieces[0]) || !text.endsWith(pieces[last])) return null;
  const end = text.length - pieces[last].length;
  const out: string[] = [];
  let at = pieces[0].length;
  for (let i = 1; i < last; i++) {
    const found = text.indexOf(pieces[i], at + 1);
    if (found === -1) return null;
    out.push(text.slice(at, found));
    at = found + pieces[i].length;
  }
  if (end <= at) return null;
  out.push(text.slice(at, end));
  return out;
}

type Pattern = { row: EditorRow; pieces: string[]; literal: number };

export type RowIndex = { exact: Map<string, EditorRow[]>; patterns: Pattern[] };

export function indexRows(rows: readonly EditorRow[]): RowIndex {
  const exact = new Map<string, EditorRow[]>();
  const patterns: Pattern[] = [];
  for (const row of rows) {
    const text = squash(row.text);
    if (!text) continue;
    // A piece is drawn a paragraph at a time, so pressing any one of them opens the whole of it.
    if (isProse(row.key)) {
      for (const p of paragraphsOf(row.text)) exact.set(squash(p), [...(exact.get(squash(p)) ?? []), row]);
      continue;
    }
    if (!/\{[^{}]+\}/.test(text)) {
      exact.set(text, [...(exact.get(text) ?? []), row]);
      continue;
    }
    // Letters, not characters: fixed text of only punctuation and spaces (". ", " · ", " of ") carries no words, so its pattern would fit almost any line.
    const pieces = piecesOf(text);
    const literal = letters(pieces.join(""));
    if (literal < MIN_LITERAL) continue;
    patterns.push({ row, pieces, literal });
  }
  return { exact, patterns };
}

/**
 * Every row the text can be: the rows with these exact words, then the templates they fit (beside a whole line word for word, only one holding half of it). Among patterns only the ones with the most fixed text
 * survive, so "Last active {ago}" beats "{who} {what}". More than one result is the which-key question: the same words
 * live under two keys (the editor asks which one this is).
 */
export function matchText(index: RowIndex, visible: string): Match[] {
  const all = matchAny(index, visible);
  // "1 card" is a whole line under one key and a piece of twenty others: the piece is offered only when nothing else fits.
  const lines = all.filter((m) => !m.row.part);
  return lines.length > 0 ? lines : all;
}

function matchAny(index: RowIndex, visible: string): Match[] {
  const direct = matchWhole(index, visible);
  if (direct.length > 0) return direct;
  // A mark the component draws beside its words ("+ Add", "More ›") is not in the row.
  const bare = squash(visible).replace(MARKS, "");
  return bare === squash(visible) ? [] : matchWhole(index, bare);
}

/** Glyphs drawn around a label, never part of its words: arrows, plus, check, cross and the middle dot. */
const MARKS = /^[+‹›←→↗▾✓✕×·•\s]+|[+‹›←→↗▾✓✕×·•\s]+$/gu;

function matchWhole(index: RowIndex, visible: string): Match[] {
  const text = squash(visible);
  if (!text) return [];
  const exact = (index.exact.get(text) ?? []).map((row) => ({ row, how: "exact" as const }));
  const need = text.length > LONG_TEXT ? letters(text) / 2 : 0;
  const hits = index.patterns.filter((p) => p.literal >= need && capture(p.pieces, text) !== null);
  const best = Math.max(0, ...hits.map((p) => p.literal));
  // Beside a whole line with these exact words, a template must hold half of them too: "{a} and {b}" fits any sentence with an "and" in it.
  const least = exact.some((m) => !m.row.part) ? letters(text) / 2 : 0;
  return [...exact, ...hits.filter((p) => p.literal === best && p.literal >= least).map((p) => ({ row: p.row, how: "pattern" as const }))];
}

/**
 * What each fill-in reads on this page: the text the row's pattern captured from the visible line, by name. Empty when
 * the line is not this row's template (an exact match, a different variation, or no visible text), and a fill-in the
 * line does not show today has no entry: the editor then names it without a value.
 */
export function fillValues(row: EditorRow, visible: string | undefined): Record<string, string> {
  const text = squash(row.text);
  if (!visible || !/\{[^{}]+\}/.test(text)) return {};
  const names = [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]);
  const seen = squash(visible);
  const pieces = piecesOf(text);
  // As `matchText`: the text as drawn, then without the marks beside it.
  const m = capture(pieces, seen) ?? capture(pieces, seen.replace(MARKS, ""));
  if (!m) return {};
  const out: Record<string, string> = {};
  names.forEach((n, i) => {
    if (!Object.hasOwn(out, n)) out[n] = m[i];
  });
  return out;
}
