// The copy editor's edits as the browser keeps them: light enough for the door to read before the overlay loads.
// `edits.ts` re-exports these and adds the validator the editor needs.

/** One edit: the row, the text it was made against (the stale check compares it with main), and the new text. */
export type Edit = { key: string; from: string; to: string };

export const EDITS_STORAGE_KEY = "the99.copyEdits";

/** The edits kept in this browser (Q2: across pages and reloads, until submitted or cleared). Never throws. */
export function readEdits(): Edit[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(EDITS_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e): e is Edit => !!e && typeof e.key === "string" && typeof e.from === "string" && typeof e.to === "string");
  } catch {
    return [];
  }
}

export function writeEdits(edits: readonly Edit[]): void {
  try {
    window.localStorage.setItem(EDITS_STORAGE_KEY, JSON.stringify(edits));
  } catch {
    // Storage blocked or full: the edits live for this page only.
  }
}

export const DRAFTS_STORAGE_KEY = "the99.copyDrafts";

/** Words typed in the editor and not yet added to the edits, by row key, so closing the editor never loses them. Never throws. */
export function readDrafts(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(DRAFTS_STORAGE_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((d): d is [string, string] => typeof d[1] === "string"));
  } catch {
    return {};
  }
}

/** Keeps each key's words, or forgets them where the value is null. */
export function writeDrafts(changes: Record<string, string | null>): void {
  try {
    const kept = Object.entries({ ...readDrafts(), ...changes }).filter((d) => d[1] !== null);
    if (kept.length === 0) window.localStorage.removeItem(DRAFTS_STORAGE_KEY);
    else window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // Storage blocked or full: the words live while the editor is open.
  }
}
