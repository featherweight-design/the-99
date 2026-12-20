import type { GuidedCut } from "../../db/schema";

/**
 * Guided polish B3: the cuts to put back once a guided pass's adds have come out of the deck (`goneIds`). A cut that was itself
 * an app card (auto) left with its add's own chain: when `withAuto` is false (the sweep, which clears app cards) it is not put
 * back, but an add of an earlier guided pass that it stood for counts as gone too, so the player's card at the chain's start
 * comes back. A cut already in the deck stays as it is, and `room` caps the copies put back so the deck never passes its body.
 */
export function cutsToRestore(cuts: readonly GuidedCut[], goneIds: ReadonlySet<string>, inDeck: ReadonlySet<string>, room: number, withAuto: boolean): { oracleId: string; quantity: number; auto: boolean }[] {
  const gone = new Set(goneIds);
  const picked = new Map<string, { quantity: number; auto: boolean }>();
  for (let grew = true; grew;) {
    grew = false;
    for (const c of cuts) {
      if (!gone.has(c.addId) || picked.has(c.cutId) || inDeck.has(c.cutId)) continue;
      if (c.auto && !withAuto) {
        if (!gone.has(c.cutId)) { gone.add(c.cutId); grew = true; }
        continue;
      }
      picked.set(c.cutId, { quantity: c.quantity, auto: c.auto });
    }
  }
  const out: { oracleId: string; quantity: number; auto: boolean }[] = [];
  let left = Math.max(0, room);
  for (const [oracleId, r] of picked) {
    const quantity = Math.min(r.quantity, left);
    if (quantity <= 0) break;
    out.push({ oracleId, quantity, auto: r.auto });
    left -= quantity;
  }
  return out;
}
