import { holdsCopy, type Availability } from "../../cards/availability";
import { isHeldCopy, isSpareCopy } from "../../decks/held-copy";

/**
 * Spare or held, for a pool card. `free` is read from the building deck's vantage, AFTER its own ask (`availability-query.ts`):
 * a card this deck already holds is covered at free >= 0, and short (a copy to get) only below it. Read as `isSpareCopy`'s
 * free > 0, the deck's own copy of every singleton reads as held, and Only cards I own drops the whole free fill.
 */
export function poolOwnership(a: Availability | undefined, inThisDeck: boolean, pullable: ReadonlySet<string> = new Set()): { spare: boolean; held: boolean } {
  // A held copy every holder of which is a deck the player selected to take cards from is theirs to move: free, like a spare (Hugh, 2026-12-22).
  // A commander or a locked card can never be pulled, so a deck holding one that way keeps it a buy.
  if (a && pullable.size > 0 && a.owned > 0) {
    const holders = a.claims.filter(holdsCopy);
    const short = inThisDeck ? a.free < 0 : isHeldCopy(a);
    if (short && holders.length > 0 && holders.every((c) => pullable.has(c.id) && !c.commander && c.locked !== true)) return { spare: true, held: false };
  }
  if (!inThisDeck) return { spare: isSpareCopy(a), held: isHeldCopy(a) };
  const owns = a !== undefined && a.owned > 0;
  return { spare: owns && a.free >= 0, held: owns && a.free < 0 };
}

/**
 * Copies of a card the selected decks hold that the build counted free: only when `poolOwnership`'s pull arm applies (every holder a
 * selected deck, none as commander or locked), and then the copies those holders hold. Zero otherwise.
 */
export function pulledCopies(a: Availability | undefined, pullable: ReadonlySet<string>): number {
  if (!a || pullable.size === 0 || a.owned <= 0) return 0;
  const holders = a.claims.filter(holdsCopy);
  if (holders.length === 0 || !holders.every((c) => pullable.has(c.id) && !c.commander && c.locked !== true)) return 0;
  // A sleeved deck holds its whole ask; a brew only what it was given. Never more than the player owns.
  return Math.min(a.owned, holders.reduce((n, c) => n + (c.mature ? c.quantity : (c.granted ?? 0)), 0));
}
