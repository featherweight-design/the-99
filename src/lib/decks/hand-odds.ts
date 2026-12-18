// Sample hand land odds (design R1, 2026-12-17). Exact hypergeometric odds from the deck's own land count, never a
// verdict: the figures sit beside the hand as evidence, the way Mana Balance shows Karsten's numbers (Hugh,
// 2026-10-10). Commander: the commander starts in the command zone, so the library is the rest of the deck; in a
// multiplayer game nobody skips the first draw (rule 103.8a), so by turn T a player has seen 7 + T cards.

/** C(n, k) as a float; exact enough for a 100-card deck. */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - Math.min(k, n - k) + i)) / i;
  return r;
}

/** P(exactly k lands) drawing `drawn` cards from `library` cards holding `lands` lands. */
export function exactly(k: number, lands: number, library: number, drawn: number): number {
  const all = choose(library, drawn);
  return all === 0 ? 0 : (choose(lands, k) * choose(library - lands, drawn - k)) / all;
}

export function between(lo: number, hi: number, lands: number, library: number, drawn: number): number {
  let p = 0;
  for (let k = lo; k <= hi; k++) p += exactly(k, lands, library, drawn);
  return p;
}

export function atLeast(k: number, lands: number, library: number, drawn: number): number {
  return between(k, Math.min(drawn, lands), lands, library, drawn);
}

export type OddsKey = "opening" | "freeMulligan" | "turn3" | "turn4";
export interface OddsRow { key: OddsKey; pct: number }

/** The four figures the Sample hand box draws, as whole percents. Null when the deck holds fewer than 7 cards. */
export function handOdds(lands: number, library: number): OddsRow[] | null {
  if (library < 7) return null;
  const opening = between(2, 4, lands, library, 7);
  // The free mulligan (Commander's first is free): a second, independent 7 when the first misses.
  const freeMulligan = 1 - (1 - opening) * (1 - opening);
  const pct = (p: number) => Math.round(p * 100);
  return [
    { key: "opening", pct: pct(opening) },
    { key: "freeMulligan", pct: pct(freeMulligan) },
    { key: "turn3", pct: pct(atLeast(3, lands, library, Math.min(library, 10))) },
    { key: "turn4", pct: pct(atLeast(4, lands, library, Math.min(library, 11))) },
  ];
}
