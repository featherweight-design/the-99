import type { StrategyKey } from "./score";

/**
 * A deck's focus as every reader carries it: one strategy, or two joined as they are stored on `decks.strategy_focus`
 * ("drain|burn", in the order they were picked). One string, so it compares by value wherever a single key did, and a
 * deck with one pick reads exactly as it always has. Client-safe: the vocabulary check is `parseFocus` (`focus.ts`).
 */
export type Focus = StrategyKey | (string & { readonly twoPicks: true });

/** The most strategies a player may pick (Hugh, 2026-12-24). */
export const FOCUS_MAX = 2;

const JOIN = "|";

/** The strategies a focus names, in the order they were picked; none for no focus. */
export function focusKeys(focus: Focus | null | undefined): StrategyKey[] {
  return focus ? (focus.split(JOIN) as StrategyKey[]) : [];
}

/** These strategies as one focus: repeats dropped, at most `FOCUS_MAX`, null for none. */
export function toFocus(keys: readonly StrategyKey[]): Focus | null {
  const picked = [...new Set(keys)].slice(0, FOCUS_MAX);
  return picked.length === 0 ? null : (picked.join(JOIN) as Focus);
}

/** The focus with its picks in one order: the same two strategies hash alike whichever was picked first. */
export const focusForHash = (focus: string): string => focus.split(JOIN).sort().join(JOIN);
