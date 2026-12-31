import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { collectionHistory } from "../../db/schema";

/** Whether a save the client minted `actionId` for was written: every save is one History entry under that id. */
export async function saveLanded(userId: string, actionId: string): Promise<boolean> {
  const [entry] = await db.select({ id: collectionHistory.id })
    .from(collectionHistory)
    .where(and(eq(collectionHistory.id, actionId), eq(collectionHistory.userId, userId)));
  return entry !== undefined;
}
