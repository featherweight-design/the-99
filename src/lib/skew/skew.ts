/**
 * Build skew, seen from the browser: a tab that loaded one deployment while the server now runs another.
 *
 * Vercel's Skew Protection pins a tab's asset and Server Action requests to its own deployment for
 * `skewProtectionMaxAge` (12 hours here, set on the Vercel project), and Next hard-navigates on a deployment
 * mismatch when the tab navigates. While that covers the tab, a mismatch alone is no reason to reload it: a reload
 * resets what the page holds in React state (a deck's filter, tab and open sheets). What the protection does not
 * close is a tab left past its window, or a lazy chunk or Server Action that fails anyway; the guard reloads such
 * a tab at a moment that loses nothing.
 * This file holds the decisions, with no DOM in them, so each can be pinned by a unit test.
 */

/** sessionStorage key holding the time of this tab's last skew reload (ms since epoch). */
export const SKEW_RELOAD_KEY = "the99:skew-reload-at";

/**
 * How long after load the tab counts as covered by Skew Protection. The project's window is 12 hours; one hour
 * less, so a tab near the edge is never left to a window that closed under it.
 */
export const SKEW_COVERED_MS = 11 * 60 * 60_000;

/** A tab reloads for skew at most once in this long, so a mismatch that a reload does not clear cannot loop. */
export const SKEW_RELOAD_GAP_MS = 60_000;

/** The deployment check runs at most once in this long per tab (`/api/live`, which reads no database). */
export const SKEW_CHECK_GAP_MS = 5 * 60_000;

/** Whether an error is the browser's or Next's report that this tab's code no longer matches the server's. */
export function isSkewError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (name === "ChunkLoadError") return true;
  // Next: a Server Action id from an older build; webpack and Turbopack: a chunk the new deploy no longer serves.
  return /Failed to find Server Action|Loading chunk [^\s]+ failed|Failed to load chunk|ChunkLoadError/i.test(message);
}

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

/** Whether Skew Protection still serves this tab its own deployment. `loadedAt` and `now` are ms since epoch. */
export function skewCovered(loadedAt: number, now: number): boolean {
  return now - loadedAt < SKEW_COVERED_MS;
}

/** What made the reload pending: the server runs another deployment, or a chunk or Server Action of ours already failed. */
export type SkewCause = "mismatch" | "error";

/** What the tab is doing that a reload would lose. */
export type Busy = { editing: boolean; dirtyForm: boolean; held: boolean };

/**
 * When a pending skew reload may fire. A route change leaves the page anyway, so it always may. A blur or the
 * moment of detection may only when nothing typed would be lost: no focused field holds text and no field on the
 * page does, and no pick or upload is in flight (`held`). A bare mismatch while Skew Protection covers the tab
 * waits for the route change alone: the tab still works, and a reload would reset the page. A failure that has
 * already happened (`error`) is the safety net and does not wait on coverage.
 */
export function mayReloadNow(busy: Busy, trigger: "detected" | "blur" | "route", cause: SkewCause, covered: boolean): boolean {
  if (trigger === "route") return true;
  if (cause === "mismatch" && covered) return false;
  return !busy.editing && !busy.dirtyForm && !busy.held;
}
