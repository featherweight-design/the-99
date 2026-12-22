// The copy editor's row list: what the overlay needs of each row `pnpm copy:sheet` would export, without the source
// positions. Built before the app builds (`scripts/copy-editor-rows.mts` writes `.generated/copy-rows.json`), never at
// request time, so the TypeScript compiler stays out of the route's trace.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type EditorRowKind = "text" | "branch" | "edit in code";

export type EditorRow = {
  /** `src/lib/copy/<file>#path.to.leaf`. */
  key: string;
  kind: EditorRowKind;
  /** Today's text, fill-ins written `{name}`. */
  text: string;
  placeholders: string[];
  /**
   * The fill-ins a new text may use, any number of times or not at all: its own placeholders plus the function's text
   * parameters. A rows file built before this field existed offers only `placeholders` (`fillsOf`).
   */
  fills?: string[];
  /** The condition that selects a branch, or the call that makes a row read-only. Empty for a plain text row. */
  context: string;
  /** Empty when editable; otherwise why the row cannot be edited here. */
  readOnly: string;
  /** A piece of a line (a plural, a clause a helper adds): offered for a text on the page only when no whole line fits it as well. */
  part?: true;
};

export const ROWS_FILE = ".generated/copy-rows.json";

const memo = new Map<string, EditorRow[]>();

/** The generated rows, or null when the build step has not run. Read once per server instance, and on every call in development, where the copy files change under a running server. */
export async function readEditorRows(root: string = process.cwd()): Promise<EditorRow[] | null> {
  const cached = memo.get(root);
  if (cached) return cached;
  try {
    const parsed: unknown = JSON.parse(await readFile(join(root, ROWS_FILE), "utf8"));
    if (!Array.isArray(parsed)) return null;
    const rows = parsed as EditorRow[];
    if (process.env.NODE_ENV === "production") memo.set(root, rows);
    return rows;
  } catch {
    return null;
  }
}
