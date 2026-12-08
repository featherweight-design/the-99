import { cache } from "react";
import { db } from "../../db";
import { heldTokenTotals } from "../tokens/hand";

/**
 * Copies of tokens the reader holds (the figure Cards shows: the hand count, else the upload's), for the collection
 * head's Export button and dialog (collection export R5). Its own module, apart from `home/summary`, so Home's cached
 * payload never reads the token tables (`check:list-cache-tables`); `cache()`d so the layout and `refreshCollectionHeader` share one query per request.
 */
export const getHeldTokenCopies = cache(async function getHeldTokenCopies(userId: string): Promise<number> {
  const held = await heldTokenTotals(db, userId);
  return held.reduce((sum, t) => sum + t.total, 0);
});
