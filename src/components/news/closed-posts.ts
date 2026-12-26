/**
 * The posts opened or closed in this document, by slug. The write retires Home's stored page, but Back re-mounts the one the
 * router already holds, which still carries the card: this keeps it closed (`arrivals-banner.tsx` does the same). Only ever
 * written in the browser, so the server's copy stays empty.
 */
const closed = new Set<string>();

export const postClosed = (slug: string): boolean => closed.has(slug);

/** Closes it; the returned function takes that back, for a write that failed. */
export function closePost(slug: string): () => void {
  closed.add(slug);
  return () => void closed.delete(slug);
}
