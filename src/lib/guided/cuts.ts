import type { GuidedCut } from "../../db/schema";

/**
 * Guided polish B3: the cuts to put back once a guided pass's adds have come out of the deck (`goneIds`). A cut
 * already in the deck stays as it is, and `room` caps the copies put back so the deck never passes its body.
 */
export function cutsToRestore(cuts: readonly GuidedCut[], goneIds: ReadonlySet<string>, inDeck: ReadonlySet<string>, room: number): { oracleId: string; quantity: number; auto: boolean }[] {
  const picked = new Map<string, { quantity: number; auto: boolean }>();
  for (const c of cuts) {
    if (goneIds.has(c.addId) && !picked.has(c.cutId) && !inDeck.has(c.cutId)) picked.set(c.cutId, { quantity: c.quantity, auto: c.auto });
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
