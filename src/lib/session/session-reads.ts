/**
 * What this session already read, so a sheet opened a second time draws at the press instead of waiting again (Hugh,
 * 2026-12-24). It holds the LAST ANSWER to a read, never the truth: whoever draws a kept answer also reads again, and the
 * fresh answer replaces it. So nothing here needs an expiry, and a write needs only to drop the reads it moved
 * (`dropReads`), which keeps a sheet from opening on what the reader has just changed.
 *
 * Client memory only: a reload starts empty, and it belongs to one signed-in reader. The shell names that reader
 * (`SessionReader`); another reader, or none, empties it, and with no reader named nothing is kept at all. A write's own
 * checks stay on the server (a trade's round, a printing's counts), so a press made on a kept answer is refused, never wrong.
 *
 * Not for a sheet the reader edits (Edit copies, a revert): a fresh answer would replace the counts under their hand.
 */

/** The most answers held; past it the oldest goes. A sheet's answer is a few KB, a friend's spares the largest. */
const MOST = 60;

let reader: string | null = null;
const kept = new Map<string, unknown>();
const inFlight = new Map<string, Promise<unknown>>();

/** The signed-in reader, from the shell. Anyone else's answers go before theirs can be read. */
export function noteReader(next: string | null): void {
  if (next === reader) return;
  reader = next;
  kept.clear();
  inFlight.clear();
}

/** The last answer to `key` this session, or undefined. Draw it, and read again (`readAgain`). */
export function keptRead<T>(key: string): T | undefined {
  return kept.get(key) as T | undefined;
}

export function keepRead(key: string, value: unknown): void {
  if (reader === null) return;
  kept.delete(key);
  kept.set(key, value);
  if (kept.size > MOST) kept.delete(kept.keys().next().value as string);
}

/**
 * Reads `key` from the server and keeps the answer. A read of the same key already out is shared, not repeated. A null
 * answer (gone, refused) is returned and drops what was kept. An answer that lands after a `dropReads` or another reader
 * is returned to its caller and not kept. With no reader named nothing is shared either: each call reads for itself.
 */
export function readAgain<T>(key: string, read: () => Promise<T>): Promise<T> {
  if (reader === null) return read();
  const out = inFlight.get(key) as Promise<T> | undefined;
  if (out) return out;
  const mine: Promise<T> = read().then(
    (value) => {
      if (inFlight.get(key) === mine) {
        inFlight.delete(key);
        if (value === null || value === undefined) kept.delete(key);
        else keepRead(key, value);
      }
      return value;
    },
    (error) => {
      if (inFlight.get(key) === mine) inFlight.delete(key);
      throw error;
    },
  );
  inFlight.set(key, mine);
  return mine;
}

/** Forgets every answer whose key starts with `prefix`, and keeps none still on its way: a write moved them. */
export function dropReads(prefix: string): void {
  for (const key of [...kept.keys()]) if (key.startsWith(prefix)) kept.delete(key);
  for (const key of [...inFlight.keys()]) if (key.startsWith(prefix)) inFlight.delete(key);
}
