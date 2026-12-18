// Sample hand's deal (design handoff design_handoff_the99_sample_hand, H2 H5 H6). Pure, so the reducer is tested apart
// from the box: a shuffled library, Commander's London mulligan with the first one free, and turn-by-turn draws.

export interface HandCopy<C> { key: string; card: C }

export interface HandDeal<C> {
  library: HandCopy<C>[];
  hand: HandCopy<C>[];
  /** Mulligans taken for this hand; the first is free (no card to the bottom). */
  mulligans: number;
  /** Cards still to choose for the bottom: mulligans − 1 until "Put on the bottom". */
  toBottom: number;
  picked: string[];
  draws: HandCopy<C>[];
}

export const HAND_SIZE = 7;
/** A seventh mulligan would keep one card; the box stops at six (README, readiness clarification 8). */
export const MULLIGAN_CAP = 6;

/** Each copy of each card, keyed apart so two copies of a basic are two cards. */
export function handCopies<C extends { oracleId: string; quantity: number }>(cards: readonly C[]): HandCopy<C>[] {
  return cards.flatMap((c) => Array.from({ length: c.quantity }, (_, i) => ({ key: `${c.oracleId}-${i}`, card: c })));
}

/** Fisher–Yates; `random` is injectable for tests. */
export function shuffled<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** A fresh 7 after `mulligans` mulligans. Null when the deck can't fill a hand. */
export function dealHand<C>(copies: readonly HandCopy<C>[], mulligans = 0, random: () => number = Math.random): HandDeal<C> | null {
  if (copies.length < HAND_SIZE) return null;
  const library = shuffled(copies, random);
  const hand = library.splice(0, HAND_SIZE);
  return { library, hand, mulligans, toBottom: Math.max(0, mulligans - 1), picked: [], draws: [] };
}

/** Mark or unmark a card for the bottom. Past the count, the oldest mark gives way. */
export function togglePick<C>(s: HandDeal<C>, key: string): HandDeal<C> {
  if (s.toBottom === 0) return s;
  const picked = s.picked.includes(key)
    ? s.picked.filter((k) => k !== key)
    : s.picked.length < s.toBottom
      ? [...s.picked, key]
      : [...s.picked.slice(1), key];
  return { ...s, picked };
}

/** The marked cards go under the library; only once exactly `toBottom` are marked. */
export function putOnBottom<C>(s: HandDeal<C>): HandDeal<C> {
  if (s.toBottom === 0 || s.picked.length !== s.toBottom) return s;
  const out = s.hand.filter((c) => s.picked.includes(c.key));
  return { ...s, hand: s.hand.filter((c) => !s.picked.includes(c.key)), library: [...s.library, ...out], toBottom: 0, picked: [] };
}

/** The next card off the top. No-op on an empty library. */
export function drawCard<C>(s: HandDeal<C>): HandDeal<C> {
  if (s.library.length === 0) return s;
  return { ...s, draws: [...s.draws, s.library[0]!], library: s.library.slice(1) };
}
