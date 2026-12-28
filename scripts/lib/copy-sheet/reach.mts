// The lines a writer could not edit on the page: ones the copy editor would not outline when the app draws them, and ones it
// would refuse any edit to. Run over the real copy by `pnpm check:copy-sheet-roundtrip`, so a new line cannot ship out of reach.
import { check, settled } from "../../../src/lib/copy-editor/edits";
import { indexRows, matchText } from "../../../src/lib/copy-editor/match";
import type { EditorRow } from "../../../src/lib/copy-editor/rows";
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
    if (r.readOnly || r.part || own(r.text) < MIN_LETTERS) continue;
    // A piece is drawn a paragraph at a time; any one of them opens it.
    const drawn = isProse(r.key) ? r.text.split("\n\n")[0] : r.text.replace(/\{[^{}]+\}/g, SAMPLE);
    if (!matchText(index, drawn).some((m) => m.row.key === r.key)) out.push(`${r.key}: not found on the page`);
    // One letter doubled: an edit no wording rule minds, so what refuses it would refuse every edit.
    const typed = r.text.replace(/(\p{L})(?=[^{}]*(?:\{|$))/u, "$1$1");
    const now = check(r, settled(r, typed)).problems.filter((p) => /line break|space at/.test(p));
    if (now.length > 0) out.push(`${r.key}: refuses every edit (${now.join(", ")})`);
  }
  return out;
}
