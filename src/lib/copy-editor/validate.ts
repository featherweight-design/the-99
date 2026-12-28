// The mechanical half of /copy-review, run on every changed row of the sheet. Only rules a machine can decide live here
// (the em-dash and US-spelling rules, length caps where the key's own name says what the string is, and the
// fill-ins); voice and vocabulary stay with the reviewer, who reads the PR body's old -> new list before merge.

/** One user-facing string of a copy module (`scripts/lib/copy-sheet/walk.mts` lists them; the editor checks edits against them). */
export type CopyRow = {
  /** `src/lib/copy/<file>#a.b[0]`, with `#t<n>` appended when a function leaf holds several text nodes. */
  key: string;
  file: string;
  /** The text as the reader sees it, holes written `{name}`. */
  text: string;
  /** Hole names in source order, repeats kept. */
  placeholders: string[];
  /**
   * The fill-ins a new text may use, each at most as often as it likes and none required: the row's own holes, plus the
   * enclosing function's parameters that hold plain text or a number (typed `string`, `number` or a union of literals of
   * those). A parameter typed anything else, or untyped, could print `null` or `[object Object]`, so it is offered only
   * where the code already writes it.
   */
  fills: string[];
  /** Read-only: the function's arguments and the condition that selects this branch. Editable rows too, for the editor. */
  context: string;
  /** Empty when editable; otherwise why the row is read-only. */
  readOnly: string;
  /** Source span of the node to replace. */
  start: number;
  end: number;
  /** The literal's quote character, kept on write. */
  quote: '"' | "'" | "`";
  isTemplate: boolean;
  /** Computed holes (`${n === 1 ? "card" : "cards"}`) are opaque to the sheet: `{h1}` stands for the source in this map. */
  holes: Record<string, string>;
  /** Where each computed hole sits in the file, so an edit to the words inside one survives an edit to the line around it. */
  holeSpans?: Record<string, { start: number; end: number }>;
  /** Found by the walker's second pass: a word inside a hole, a local or a helper, with no property path a test could read. */
  inner?: true;
  /** An inner row that is a piece of a line, not a line: words inside a hole, a local, or a helper other leaves call. */
  part?: true;
};

/** British spellings the app does not use. A short list on purpose: a long one flags legitimate words. */
const BRITISH: [RegExp, string][] = [
  [/\bcolou?rs?\b(?<=colour|colours)/i, "color"],
  [/\bfavourite/i, "favorite"],
  [/\borganis/i, "organiz"],
  [/\bcentre/i, "center"],
  [/\bcancelled\b/i, "canceled"],
  [/\bgrey\b/i, "gray"],
  [/\bbehaviour/i, "behavior"],
  [/\blicence\b/i, "license"],
  [/\bcatalogue/i, "catalog"],
  [/\bminimis|\bmaximis|\brecognis|\bcustomis|\banalys(e|ed|es|ing)\b/i, "the -ize / -yze spelling"],
];
/** A cap, in words, where the last segment of the key names the kind of string. A hole counts as one word. */
const CAPS: Record<string, number> = { label: 3, cta: 3, button: 3, chip: 3, title: 8, head: 8, eyebrow: 5 };

export const wordCount = (t: string) => t.replace(/\{[^{}]+\}/g, "x").trim().split(/\s+/).filter(Boolean).length;

/** The fill-ins a new text may use; a row built before `fills` existed offers only its own placeholders. */
export const fillsOf = (row: Pick<CopyRow, "placeholders"> & { fills?: readonly string[] }): readonly string[] => row.fills ?? row.placeholders;

/** The word cap the key's own name sets (its last path segment, `#t<n>` aside), or undefined when it sets none. */
export function wordCap(key: string): { seg: string; cap: number | undefined } {
  const seg = key.split("#")[1]?.split(/[.\[#]/).filter(Boolean).filter((s) => !/^t\d+$/.test(s)).pop() ?? "";
  return { seg, cap: CAPS[seg] };
}

/**
 * The new text with today's leading and trailing space. A clause the code joins to the one before it (" With Add, nothing leaves.")
 * needs its space, which a writer cannot see in the field; a whole line has none to add.
 */
export function keepEdges(from: string, next: string): string {
  const [, lead, trail] = /^(\s*)[^]*?(\s*)$/.exec(from) ?? ["", "", ""];
  return next.trim() === "" ? next.trim() : `${lead}${next.trim()}${trail}`;
}

/**
 * A row that holds a whole piece, its paragraphs parted by a blank line: a feature post's note and its What went into it
 * (`lib/copy/news-posts.ts`). The editor opens it in a writing box, and a paragraph may be added or dropped.
 */
export const isProse = (key: string): boolean => /^src\/lib\/copy\/news-posts\.ts#newsPostsCopy\.\w+\.(note|went)$/.test(key);

/** A piece's paragraphs, in order. */
export const paragraphsOf = (text: string): string[] => text.split(/\s*\n\s*/).map((p) => p.trim()).filter(Boolean);

/** The landing demo's step lines, which the page draws as paragraphs, so one with a single paragraph today may gain another. */
const takesParagraphs = (key: string): boolean => /^src\/lib\/copy\/landing\.ts#landingCopy\.demo\.(steps\[\d+\]|\w+Step)\.line$/.test(key);

/** The breaks a row's text may hold, shortest first: a blank line in a piece or a demo step, and in any other line only the kinds today's text already has. */
export const breaksOf = (row: Pick<CopyRow, "key" | "text">): string[] => (isProse(row.key) || takesParagraphs(row.key) ? ["\n\n"] : [...new Set(row.text.match(/\n+/g) ?? [])].sort((a, b) => a.length - b.length));

/**
 * A typed line's breaks, each written as one today's text has: taking out a whole paragraph leaves two blank lines, and one
 * Backspace at a blank line leaves half of it. A line that takes no break is returned as typed.
 */
export function keepBreaks(row: Pick<CopyRow, "key" | "text">, next: string): string {
  const kinds = breaksOf(row);
  if (kinds.length === 0 || next === row.text) return next;
  return next.replace(/\s*\n\s*/g, (gap) => {
    const typed = gap.split("\n").length - 1;
    return kinds.find((k) => k.length >= typed) ?? kinds[kinds.length - 1];
  });
}

/** Why a new text cannot replace the row's, or [] when it can. */
export function problems(row: CopyRow, next: string): string[] {
  const out: string[] = [];
  if (row.readOnly) return [`this row is read-only (${row.readOnly})`];
  if (next === "") out.push("no text (a line cannot be emptied)");
  // A break the line does not already use is refused, and in a piece a space beside one; `settled` writes every typed one right.
  const kinds = breaksOf(row);
  const loose = isProse(row.key) && /[^\S\n]\n|\n[^\S\n]/.test(next);
  if (loose || next.includes("\r") || (next.match(/\n+/g) ?? []).some((b) => !kinds.includes(b))) out.push("a line break in the text");
  if (next !== keepEdges(row.text, next)) out.push("a different space at the start or end");
  // Any fill-in the line's code passes may be used, moved, repeated or dropped; a name it does not pass is refused, which is
  // also how an edit made under a name since renamed is refused.
  const fills = fillsOf(row);
  const unknown = [...new Set([...next.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).filter((h) => !fills.includes(h)))];
  if (unknown.length) out.push(`${unknown.map((h) => `{${h}}`).join(" ")} ${unknown.length === 1 ? "is not a fill-in" : "are not fill-ins"} this line has (${fills.length ? fills.map((p) => `{${p}}`).join(" ") : "it has none"})`);
  if (/[{}]/.test(next.replace(/\{\{[^{}]*\}\}|\{[^{}]*\}/g, ""))) out.push("a brace that is not part of a fill-in");
  if (next.includes("—") && next !== "—") out.push("an em dash (use a period, comma or colon)");
  for (const [re, us] of BRITISH) if (re.test(next)) out.push(`British spelling (US: ${us})`);
  const { seg, cap } = wordCap(row.key);
  if (cap !== undefined && wordCount(next) > cap) out.push(`${wordCount(next)} words in a "${seg}" (cap ${cap})`);
  return out;
}
