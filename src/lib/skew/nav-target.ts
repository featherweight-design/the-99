// Where a navigation in flight is headed, so a skew reload lands there instead of back on the page being left.
// `NavigationPendingProvider` records each pending link's href as it reports; the skew guard reads it at the moment
// it reloads. A reload with no navigation pending reloads the page the reader is on, as before.
const pending = new Map<string, string>();

/** One pending link's destination, or null once that link is no longer pending. Insertion order is press order. */
export function noteNavTarget(id: string, href: string | null): void {
  pending.delete(id);
  if (href !== null) pending.set(id, href);
}

/**
 * The address a reload should load: the latest pending navigation's target, or null to reload in place.
 * Only a same-origin address qualifies (a path, a query or a hash); anything else is never a router navigation.
 */
export function skewReloadTarget(): string | null {
  const last = [...pending.values()].at(-1);
  return last !== undefined && /^[/?#]/.test(last) && !last.startsWith("//") ? last : null;
}
