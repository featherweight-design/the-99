/**
 * Build skew, seen from the browser: a tab that loaded one deployment while the server now runs another.
 *
 * A tab stays on the version it loaded for the whole visit (Hugh, 2026-12-29): a release alone never reloads it, and
 * the next version arrives when the app is opened fresh, because a document load always gets the latest. Vercel's Skew
 * Protection makes that work by answering the tab's page, asset and Server Action requests from its own deployment
 * until that deployment is older than `skewProtectionMaxAge` (docs/agents/ops.md), counted from when it was CREATED.
 * Past it, the next move to another page is answered by the live build and Next itself loads that page as a document.
 *
 * Two things reload an open tab: a hotfix (`hotfix.ts`), and a lazy chunk or Server Action that has already failed.
 * This file holds the decisions, with no DOM in them, so each can be pinned by a unit test.
 */

/** sessionStorage key holding the time of this tab's last skew reload (ms since epoch). */
export const SKEW_RELOAD_KEY = "the99:skew-reload-at";

/** A tab reloads for skew at most once in this long, so a mismatch that a reload does not clear cannot loop. */
export const SKEW_RELOAD_GAP_MS = 60_000;

/** A hotfix check that got its answer is not repeated within this long per tab (`/api/live`, which reads no database). */
export const SKEW_CHECK_GAP_MS = 5 * 60_000;

/** Whether an error is the browser's or Next's report that this tab's code no longer matches the server's. */
export function isSkewError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (name === "ChunkLoadError") return true;
  // Next: a Server Action id from an older build; webpack and Turbopack: a chunk the new deploy no longer serves.
  return /Failed to find Server Action|Loading chunk [^\s]+ failed|Failed to load chunk|ChunkLoadError/i.test(message);
}

/**
 * Next's client report that the build answering has no such Server Action. Not proof of skew by itself: Next has also
 * raised it on a tab whose own build answered (2026-12-19), so the guard asks whether the tab is still served before reloading.
 */
export function isActionGone(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === "UnrecognizedActionError";
}

/** Fired on `window` by the client error reporter with an error a component caught, so the guard sees those too. */
export const CAUGHT_ERROR_EVENT = "the99:caught-error";

/** Both ids known and different. A local server or a failed read has no id, and no id is never skew. */
export function deploymentsDiffer(local: string | null | undefined, remote: string | null | undefined): boolean {
  return Boolean(local) && Boolean(remote) && local !== remote;
}

/** Whether the loop guard lets this tab reload now. An unreadable store says no: a reload that cannot be counted could loop. */
export function mayReload(read: () => string | null, now: number): boolean {
  let last: string | null;
  try {
    last = read();
  } catch {
    return false;
  }
  // A value that is not a number (a corrupt store) counts as no reload yet; the reload then rewrites it.
  const at = last === null ? Number.NaN : Number(last);
  return Number.isNaN(at) || now - at >= SKEW_RELOAD_GAP_MS;
}

/** Whether the live build carries a hotfix this tab's build does not. A build from before levels, or a failed read, has none. */
export function hotfixDue(mine: number, live: unknown): boolean {
  return typeof live === "number" && live > mine;
}

/** What made the reload pending: the live build carries a hotfix, or a chunk or Server Action of ours already failed. */
export type SkewCause = "hotfix" | "error";

/** What the tab is doing that a reload would lose. `over`: a sheet, dialog or menu is open over the page. */
export type Busy = { editing: boolean; dirtyForm: boolean; held: boolean; over: boolean };

/**
 * When a pending skew reload may fire. A route change leaves the page anyway, so it always may. A blur, or the moment
 * of detection, may only when nothing typed would be lost: no focused field holds text and no field on the page does,
 * and no pick or upload is in flight (`held`). A hotfix also waits for whatever is open over the page to close; a
 * failure that has already happened does not, because what is open may be what failed.
 */
export function mayReloadNow(busy: Busy, trigger: "detected" | "blur" | "route", cause: SkewCause): boolean {
  if (trigger === "route") return true;
  if (cause === "hotfix" && busy.over) return false;
  return !busy.editing && !busy.dirtyForm && !busy.held;
}
