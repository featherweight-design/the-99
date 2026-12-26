// The copy editor's submission: the edits an admin sends, checked for shape and size. Its two imports are the copy file and
// the rules, which import nothing, so the submit route (bundled by Next) and the workflow's script (run by tsx, from `scripts/`)
// share one parser; the wording rules are `problems()`'s, run
// by whoever holds the rows.
import { copyEditorCopy } from "../copy/copy-editor";
import { isProse } from "./validate";

/** At most this many edited rows in one submission. */
export const MAX_EDITS = 100;
/** The longest `key`, `from` or `to` accepted. The longest line is a paragraph of the privacy page, 743 characters. */
export const MAX_TEXT = 1_500;
/** The longest `from` or `to` of a whole piece (`isProse`): about 900 words. */
export const MAX_PROSE = 5_000;
/** The serialized edits, in characters. A workflow_dispatch's inputs may hold 65,535 in all; this leaves room for the branch. */
export const MAX_EDITS_CHARS = 60_000;
/** What the route names the branch and the workflow checks it against: UTC date and time to the second, then four random hex digits so two submissions in one second cannot collide. */
export const EDIT_BRANCH_RE = /^copy-edit-\d{8}-\d{6}-[0-9a-f]{4}$/;
const KEY_RE = /^src\/lib\/copy\/(?:legal\/)?[A-Za-z0-9._-]+\.ts#[A-Za-z0-9._\[\]#-]+$/;

export type SubmittedEdit = { key: string; from: string; to: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** `copy-edit-20261124-183512-a1b2`: UTC time, then four hex digits (random unless a test passes them). */
export function editBranch(now: Date, suffix: string = globalThis.crypto.randomUUID().slice(0, 4)): string {
  const d = now;
  return `copy-edit-${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}-${suffix}`;
}

/** The edits of a submission body `{ edits: [{ key, from, to }] }`, only those three fields of each, or the first thing wrong with it (and the edit's key, when the fault is one edit's and it has one). */
export function parseSubmission(raw: unknown): { edits: SubmittedEdit[] } | { error: string; key?: string } {
  const s = copyEditorCopy.submission;
  const list = raw && typeof raw === "object" ? (raw as { edits?: unknown }).edits : undefined;
  if (!Array.isArray(list)) return { error: s.notList };
  if (list.length === 0) return { error: s.empty };
  if (list.length > MAX_EDITS) return { error: s.tooMany(MAX_EDITS) };
  const edits: SubmittedEdit[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const e = item as Partial<Record<keyof SubmittedEdit, unknown>> | null;
    if (!e || typeof e !== "object" || typeof e.key !== "string" || typeof e.from !== "string" || typeof e.to !== "string") return { error: s.notText };
    if (e.key.length > MAX_TEXT || !KEY_RE.test(e.key)) return { error: s.badKey };
    const max = isProse(e.key) ? MAX_PROSE : MAX_TEXT;
    if (e.from.length > max || e.to.length > max) return { error: s.tooLong(max), key: e.key };
    if (e.to === "") return { error: s.emptyLine, key: e.key };
    if (e.to === e.from) return { error: s.unchanged, key: e.key };
    if (seen.has(e.key)) return { error: s.twice, key: e.key };
    seen.add(e.key);
    edits.push({ key: e.key, from: e.from, to: e.to });
  }
  if (JSON.stringify(edits).length > MAX_EDITS_CHARS) return { error: s.tooBig };
  return { edits };
}
