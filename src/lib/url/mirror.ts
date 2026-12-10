// Writing the address bar without navigating: every `history.replaceState` a page makes to mirror
// its own state (a filter, a sort, a view, an open card) or to strip a one-time parameter.
//
// `pushUrl` is the same write as a NEW history entry, for the state a reader expects Back to undo (a folder, a view): only
// from a press, never from an effect, and under the same two rules. A filter, a sort or a stripped parameter stays a `mirrorUrl`.
//
// `mirrorState` is the same write for the entry's STATE alone (a revealed window, a scroll
// offset): the address is left as it is, so Back to this entry hands the state back.
//
// Next patches `history.replaceState` so the router adopts whatever URL it is given, and adopting
// a URL while a navigation is pending DROPS that navigation. Measured on main (1f's startup
// diagnostic, 2026-09-29): a push to /decks, then /collection's and /discover's mirror effects
// re-wrote the page's OWN current URL ~700ms later, and in 3 of 4 cases the reader never left.
// So every mirror goes through here, under two rules:
//
//   1. A write equal to the live URL is not made. It changes nothing a reader can see, and it is
//      the write that was adopted over the pending push.
//   2. A write is made only on the page it describes. Its path must be the live one, and the live
//      one must be the path the router has committed. A browser Back or Forward changes the
//      address before Next commits the new page, so a late write from the page being left would
//      otherwise land over the destination, whether it named its own path or read the live one.

// The route the router has committed, as the shell's provider reads it from `usePathname()`; null
// outside the provider. It stays on the page being left until Next commits a Back or Forward,
// while `location` has already moved to the destination.
let routePath: string | null = null;

const sameAsLive = (url: URL) =>
  url.pathname === window.location.pathname &&
  url.search === window.location.search &&
  url.hash === window.location.hash;

/** Whether a write to `href` may be made now: not already there, on the page it describes, and on the router's own page. */
function writable(url: URL): boolean {
  if (sameAsLive(url) || url.pathname !== window.location.pathname) return false;
  // The live address must be the router's own page. A mirror that builds its href from
  // `location.pathname` passes the line above by construction, so this is what stops it after a
  // Back or Forward has moved the address but not yet the page.
  return routePath === null || window.location.pathname === routePath;
}

/** Mirror `href` into the address bar, unless it is already there or the page has been left. */
export function mirrorUrl(href: string | URL, state: unknown = null): void {
  const url = new URL(href, window.location.href);
  if (!writable(url)) return;
  // The caller's own form, so a relative `?query` stays relative exactly as it was written.
  window.history.replaceState(withoutRouterMarks(state), "", href);
}

/**
 * Merge `patch` into this entry's history state, keeping the address. Made only on the page the
 * router has committed, so a late write from a page being left cannot land on the destination's
 * entry. Call it from a press, or from the effect that follows one (a window the reader just changed), never from an effect that runs on mount alone.
 */
export function mirrorState(patch: Record<string, unknown>): void {
  const live = window.location;
  if (routePath !== null && live.pathname !== routePath) return;
  const current = withoutRouterMarks(window.history.state);
  const base = current !== null && typeof current === "object" ? current : {};
  window.history.replaceState({ ...base, ...patch }, "", `${live.pathname}${live.search}${live.hash}`);
}

/** This entry's history state, or null: what Back hands to a page remounting on it. */
export function readEntryState(): Record<string, unknown> | null {
  const state: unknown = window.history.state;
  return state !== null && typeof state === "object" ? (state as Record<string, unknown>) : null;
}

/** Put `href` in the address bar as a new entry, under the same rules as `mirrorUrl`: Back then undoes it. */
export function pushUrl(href: string | URL, state: unknown = null): void {
  const url = new URL(href, window.location.href);
  if (!writable(url)) return;
  window.history.pushState(withoutRouterMarks(state), "", href);
}

// Next's patched `replaceState` treats a state carrying `__NA` or `_N` as its own write and skips
// adopting the URL, so `useSearchParams` and the router's canonical URL would keep the old query.
// A caller passing `window.history.state` hands those marks over; Next copies its own internals
// back onto the state it is given, so dropping them loses nothing.
function withoutRouterMarks(state: unknown): unknown {
  if (state === null || typeof state !== "object" || !("__NA" in state || "_N" in state)) return state;
  const { __NA: _na, _N: _n, ...rest } = state as Record<string, unknown>;
  return rest;
}

/** The shell's navigation-pending provider reports the router's committed path here. */
export function setRoutePath(next: string | null): void {
  routePath = next;
}
