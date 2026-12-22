// The pure halves of `scripts/measure-decks.mjs`.

/**
 * Runs in the page from its first moment: `window.__listAt` is when the first card row was DRAWN. A streamed row sits in a
 * hidden element until React moves it into place, so a row that takes no room does not count.
 */
export function mark() {
  const look = () => {
    const row = document.querySelector("[data-decklist-row]");
    if (row && row.getClientRects().length > 0) window.__listAt = performance.now();
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** The middle value, rounded; the mean of the middle two for an even count; null for none. */
export function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

/** One row per deck: its first load of the run, then the median of the later ones. */
export function table(loads) {
  const ms = (v) => (v == null ? "-" : String(Math.round(v)));
  const rows = loads.map(([first, ...later], i) => `| ${i + 1} | ${ms(first?.list)} | ${ms(first?.full)} `
    + `| ${ms(median(later.map((l) => l.list)))} | ${ms(median(later.map((l) => l.full)))} |`);
  return ["| Deck | First: list | First: full | Later: list | Later: full |", "|---|---|---|---|---|", ...rows].join("\n");
}
