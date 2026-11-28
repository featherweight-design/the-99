import { eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { userPrefs } from "../../db/schema";

type Writer = Pick<typeof db, "insert">;

/**
 * The Tuning landing's how-to intro (handoff `design_handoff_the99_tuning_hub/addendum-intro`, G1): open until the
 * reader's first Suggested changes run or the intro's Hide, folded to its line from then on. Per account, decided on
 * the server, so a reader who has tuned once never sees the four steps open again on another deck or device.
 */

/** When this reader was done with the intro (`user_prefs.tuning_intro_seen_at`), or null. No row reads as never. */
export async function readTuningIntroSeen(userId: string): Promise<Date | null> {
  const rows = await db
    .select({ seenAt: userPrefs.tuningIntroSeenAt })
    .from(userPrefs)
    .where(eq(userPrefs.userId, userId))
    .limit(1);
  return rows[0]?.seenAt ?? null;
}

/**
 * Marks the intro seen. Written ONLY while the column is null: `user_prefs` carries the `user_data_touch` stamp trigger
 * (0123), which fires on any UPDATE, a no-op one included, so every later run would otherwise retire the reader's
 * cached Home and `/decks` for nothing. Apart so a test can render its SQL.
 */
export function markTuningIntroSeenWrite(userId: string, q: Writer = db) {
  return q
    .insert(userPrefs)
    .values({ userId, tuningIntroSeenAt: sql`now()` })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: { tuningIntroSeenAt: sql`now()` },
      setWhere: isNull(userPrefs.tuningIntroSeenAt),
    })
    .returning({ seenAt: userPrefs.tuningIntroSeenAt });
}

/** Marks the intro seen for this reader: true only for the one call that wrote the mark. */
export async function markTuningIntroSeen(userId: string): Promise<boolean> {
  return (await markTuningIntroSeenWrite(userId)).length === 1;
}
