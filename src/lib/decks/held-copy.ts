import { CARD_CAP_CENTS } from "../precons/upgrade/constants";

/**
 * A card another deck holds (Hugh's ruling, 2026-12-19; `docs/agents/held-copies.md`). Every builder decides the
 * held-copy rules here, so no two surfaces can disagree about which owned card is free and which is a second copy.
 */

/**
 * H2: the most a NEW copy of a held card may cost for a builder to offer it. The same $12 per-card limit the guided
 * build's Buy some cards promises ("each under $12"), so the player learns one number.
 */
export const HELD_COPY_CEILING_CENTS = CARD_CAP_CENTS;

/**
 * H1: an owned card with no copy free of every other deck. `a` is `loadAvailability`'s row, read from the building
 * deck's vantage (`excludeDeckId`); that read lists owned cards alone, so a row is an owned card. No row
 * (`undefined`) is no claim: the card is spare, as everywhere else.
 */
export function isHeldCopy(a: { free: number } | undefined): boolean {
  return a !== undefined && a.free <= 0;
}

/** H2: whether a builder may offer a held card, as a buy, at this price for a new copy. Unpriced is never offered. */
export function heldCopyOffered(cents: number | null | undefined): boolean {
  return cents != null && cents <= HELD_COPY_CEILING_CENTS;
}

/** H7: an owned card with a copy free of every other deck. It costs $0: never a buy, never charged to a budget. */
export function isSpareCopy(a: { owned: number; free: number } | undefined): boolean {
  return a !== undefined && a.owned > 0 && a.free > 0;
}
