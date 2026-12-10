import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { collectionItems } from "../../db/schema";
import { foldAdded } from "../collection/added-at";

/**
 * Each owned commander's two Date added figures: `added` unix MINUTES of its newest EXACT holding, else `since`
 * unix DAYS of its oldest dated one, the same fold `/collection` sorts by (`foldAdded`). A commander nothing
 * could date has no entry. Read per request and never cached with the rankings, which are shared by every order.
 */
export type LaneDates = Record<string, { added?: number; since?: number }>;

export async function loadLaneDates(userId: string, oracleIds: readonly string[]): Promise<LaneDates> {
  if (oracleIds.length === 0) return {};
  const rows = await db
    .select({ oracleId: collectionItems.oracleId, addedAt: collectionItems.addedAt, addedExact: collectionItems.addedExact })
    .from(collectionItems)
    .where(and(eq(collectionItems.userId, userId), inArray(collectionItems.oracleId, [...oracleIds])));
  const folded = new Map<string, { exact?: number; since?: number }>();
  for (const r of rows) if (r.addedAt) folded.set(r.oracleId, foldAdded(folded.get(r.oracleId) ?? {}, r));
  const out: LaneDates = {};
  for (const [id, f] of folded) {
    // Mirrors `BrowseCard`: the exact figure wins, and `since` only stands when no holding has an exact one.
    if (f.exact !== undefined) out[id] = { added: f.exact };
    else if (f.since !== undefined) out[id] = { since: f.since };
  }
  return out;
}
