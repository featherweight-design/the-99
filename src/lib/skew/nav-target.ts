// Where a navigation in flight is headed, so a skew reload lands there instead of back on the page being left.
// `NavigationPendingProvider` records each pending link's href as it reports; the skew guard reads it at the moment
// it reloads. A reload with no navigation pending reloads the page the reader is on, as before. Like the provider's
// own map, a link keeps its first place when it re-reports, so both name the same latest target.
const pending = new Map<string, string>();

/** One pending link's destination, or null once that link is no longer pending. */
export function noteNavTarget(id: string, href: string | null): void {
  if (href === null) pending.delete(id);
  else pending.set(id, href);
}

/**
 * The address a reload should load: the latest pending navigation's target, or null to reload in place.
 * Resolved against the current address, so only a same-origin page qualifies (never an `/api/` route handler or file); a backslash or tab spelling of `//host`
 * resolves off-origin and is refused.
 */
export function skewReloadTarget(): string | null {
  const last = [...pending.values()].at(-1);
  if (last === undefined) return null;
  try {
    const url = new URL(last, window.location.href);
    return url.origin === window.location.origin && !url.pathname.startsWith("/api/") ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}
