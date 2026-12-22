/**
 * Loading bars creep, never fill (Hugh, 2026-12-22): a bar that waits on work it cannot measure grows quickly at first, then ever
 * more slowly, and stops short of full; only the result arriving ends it. `usualMs` is how long the wait usually takes: the bar is
 * about 70% of the way there by then. A bar with a real count (`done / total`) draws that instead.
 */
export const CREEP_MAX = 0.9;

export function creep(elapsedMs: number, usualMs: number): number {
  if (!(elapsedMs > 0) || !(usualMs > 0)) return 0;
  return CREEP_MAX * (1 - Math.exp((-1.5 * elapsedMs) / usualMs));
}
