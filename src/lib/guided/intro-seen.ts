import { eq, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { userPrefs } from "../../db/schema";

type Writer = Pick<typeof db, "insert">;

/**
 * Guided build's How it works (addendum-guided-wait H4): open on the sheet's Strategy step until the reader's first drafted (v2)
 * build or the panel's Hide, folded from then on. Per account, so it holds on every device. Help me choose's intro mark
 * (`lib/intake/intro-seen.ts`) is the pattern.
 */

/** When this reader was done with the intro (`user_prefs.guided_intro_seen_at`), or null. No row reads as never. */
export async function readGuidedIntroSeen(userId: string): Promise<Date | null> {
  const rows = await db
    .select({ seenAt: userPrefs.guidedIntroSeenAt })
    .from(userPrefs)
    .where(eq(userPrefs.userId, userId))
    .limit(1);
  return rows[0]?.seenAt ?? null;
}

/**
 * Marks the intro seen. Written ONLY while the column is null: `user_prefs` carries the `user_data_touch` stamp trigger (0123), which
 * fires on any UPDATE, a no-op one included, so every later build would otherwise retire the reader's cached Home and `/decks` for
 * nothing. Apart so a test can render its SQL.
 */
export function markGuidedIntroSeenWrite(userId: string, q: Writer = db) {
  return q
    .insert(userPrefs)
    .values({ userId, guidedIntroSeenAt: sql`now()` })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: { guidedIntroSeenAt: sql`now()` },
      setWhere: isNull(userPrefs.guidedIntroSeenAt),
    })
    .returning({ seenAt: userPrefs.guidedIntroSeenAt });
}

/** Marks the intro seen for this reader: true only for the one call that wrote the mark. */
export async function markGuidedIntroSeen(userId: string): Promise<boolean> {
  return (await markGuidedIntroSeenWrite(userId)).length === 1;
}
