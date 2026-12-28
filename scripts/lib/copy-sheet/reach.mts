// The lines a writer could not edit on the page: ones the copy editor would not outline when the app draws them, and ones it
// would refuse any edit to for its breaks, edge spaces or length. Run over the real copy by `pnpm check:copy-sheet-roundtrip`, so a
// new line cannot ship out of reach that way.
import { check, settled } from "../../../src/lib/copy-editor/edits";
import { indexRows, matchText } from "../../../src/lib/copy-editor/match";
import type { EditorRow } from "../../../src/lib/copy-editor/rows";
import { MAX_PROSE, MAX_TEXT } from "../../../src/lib/copy-editor/submission";
import { isProse, type CopyRow } from "../../../src/lib/copy-editor/validate";

/** What a fill-in reads in the drawn sample: no copy line holds it. */
const SAMPLE = "Zzyzx";
/** Below this many letters of its own a template can lose to another line that fits the same text, and All lines reaches it. */
const MIN_LETTERS = 20;

const own = (text: string) => (text.replace(/\{[^{}]+\}/g, "").match(/\p{L}/gu) ?? []).length;

/** `rows` as the sheet reads them; one reason per line out of reach. */
export function outOfReach(rows: readonly CopyRow[]): string[] {
  const lines: EditorRow[] = rows.map((r) => ({ ...r, kind: "text" }));
  const index = indexRows(lines);
  const out: string[] = [];
  for (const r of lines) {
    if (r.readOnly || own(r.text) < MIN_LETTERS) continue;
    // A piece is drawn a paragraph at a time; any one of them opens it.
    const drawn = isProse(r.key) ? r.text.split("\n\n")[0] : r.text.replace(/\{[^{}]+\}/g, SAMPLE);
    // A piece of a longer line opens with that line, and is matched alone only when no whole line fits.
    if (!r.part && !matchText(index, drawn).some((m) => m.row.key === r.key)) out.push(`${r.key}: not found on the page`);
    if (r.text.length > (isProse(r.key) ? MAX_PROSE : MAX_TEXT)) out.push(`${r.key}: too long to submit an edit to`);
    // One letter doubled. A wording rule (a cap, a spelling) may refuse it and pass a better edit; a break or an edge space the
    // line already has would refuse them all.
    const typed = r.text.replace(/(\p{L})(?=[^{}]*(?:\{|$))/u, "$1$1");
    const now = check(r, settled(r, typed)).problems.filter((p) => /line break|space at/.test(p));
    if (now.length > 0) out.push(`${r.key}: refuses every edit (${now.join(", ")})`);
  }
  return out;
}
