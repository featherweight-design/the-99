// The copy editor's edits: what an admin has changed in this browser and not yet submitted, the variations a line
// edits together, and the rule check an edit must pass. The rules are the copy sheet's own (`problems()`), never a
// second set: the same function the import runs on the server.
import { breaksOf, fillsOf, isProse, keepBreaks, keepEdges, paragraphsOf, problems, wordCap, wordCount } from "./validate";
import type { EditorRow } from "./rows";

export { EDITS_STORAGE_KEY, readDrafts, readEdits, writeDrafts, writeEdits, type Edit } from "./edits-store";

/** A function leaf holding several texts has `#t<n>` appended to its key; those rows are one line's variations. */
export const baseKey = (key: string) => key.replace(/#t\d+$/, "");

/** The rows an editor edits together with this one: its variations in source order, or just itself. */
export function variationsOf(rows: readonly EditorRow[], row: EditorRow): EditorRow[] {
  if (row.kind !== "branch") return [row];
  const base = baseKey(row.key);
  const all = rows.filter((r) => r.kind === "branch" && baseKey(r.key) === base);
  return all.length > 1 ? all : [row];
}

/** The words a label is built from (`copyEditorCopy.editor`). */
export type LabelWords = {
  when: (cond: string) => string;
  otherwise: string;
  variationN: (variationNumber: number) => string;
  /** The words sit in one fill-in of a longer line. */
  inHole: (hole: string) => string;
  isNot: (name: string, value: string) => string;
  one: string;
  many: string;
};

/** One recorded condition in words: `n === 1` is "n is 1", `not (n === 0)` is "n is not 0", the rest as recorded. */
function inWords(cond: string, t: LabelWords): string {
  if (cond === "the singular form") return t.one;
  if (cond === "the plural form") return t.many;
  const not = /^not \((\S+) === ([^&|]+)\)$/.exec(cond);
  if (not) return t.isNot(not[1], not[2]);
  return cond.replace(/\s*===\s*/g, " is ");
}

/**
 * What a variation is for, from the condition the export records ("(n) when n === 1"): "When n is 1", "Otherwise" for a
 * lone negation, "In {h1} when n is 1" for words inside a longer line's fill-in, and "Variation <i>" when the export
 * recorded none.
 */
export function variationLabel(context: string, index: number, t: LabelWords): string {
  const cond = /\bwhen (.+)$/.exec(context.split(" | ")[0])?.[1]?.trim();
  if (!cond) return t.variationN(index + 1);
  const [, hole, rest = ""] = /^(?:inside \{(\w+)\})?(?: and )?(.*)$/.exec(cond) ?? [];
  const conds = rest ? rest.split(" and ") : [];
  const words = conds.length === 0 ? "" : conds.length === 1 && /^not \(.+\)$/.test(conds[0]) ? t.otherwise : t.when(conds.map((c) => inWords(c, t)).join(" and "));
  if (!hole) return words;
  return words ? `${t.inHole(hole)} ${words.charAt(0).toLowerCase()}${words.slice(1)}` : t.inHole(hole);
}

export type Check = { problems: string[]; words: number; cap: number | undefined };

/** What Enter types in this line's field: the widest break the line takes, or none where a break would be refused. */
export const enterBreak = (row: EditorRow): string => breaksOf(row).at(-1) ?? "";

/**
 * What a typed text is checked and saved as: with today's edge spaces, which the field does not show (`keepEdges`). In a piece
 * every break typed, however many lines it left, is one blank line between paragraphs; in any other line it is a break the line
 * already has (`keepBreaks`).
 */
export const settled = (row: EditorRow, typed: string) => keepEdges(row.text, isProse(row.key) ? paragraphsOf(typed).join("\n\n") : keepBreaks(row, typed));

/**
 * The copy sheet's refusals for a new text, and its word count with fill-ins counted as one. Today's own words are never
 * refused: a line edits together with its variations, and one of them breaking a newer rule must not block the rest.
 */
export function check(row: EditorRow, next: string): Check {
  if (next === row.text && !row.readOnly) return { problems: [], words: wordCount(next), cap: wordCap(row.key).cap };
  // `problems` reads only `key`, `text`, `placeholders`, `fills` and `readOnly`; the source span fields belong to the build step.
  return { problems: problems(row as unknown as Parameters<typeof problems>[0], next), words: wordCount(next), cap: wordCap(row.key).cap };
}

/** An edit is worth keeping only when it says something other than today's words. */
export const changed = (row: EditorRow, to: string) => to !== row.text;

/** The line's own fill-ins its text uses, each once, in the order they appear: one note line each. A name the line does not supply gets none (its refusal says why). */
export function usedFills(row: EditorRow, text: string): string[] {
  const fills = new Set(fillsOf(row));
  return [...new Set([...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]))].filter((f) => fills.has(f));
}

/** The fill-ins this line may use that the text does not, in the order the line offers them: what an insert control lists. */
export function unusedFills(row: EditorRow, text: string): string[] {
  const used = new Set([...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]));
  return fillsOf(row).filter((f) => !used.has(f));
}
