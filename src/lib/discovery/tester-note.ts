import { isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { isAdmin } from "../admin/access";
import { TESTER_NOTE_PREVIEW } from "./tester-note-preview";
import { flagGroupMembers, flyerCodes, userPrefs } from "../../db/schema";
import { launched } from "../rewards/launch";

type Reader = Pick<typeof db, "select">;
type Writer = Pick<typeof db, "insert">;

/**
 * The card-shop tester thank-you note's due check (addendum-tester-note): the reader is in a flag group a flyer code
 * feeds (a shop sign-up; an invitee is never in one) and has never opened the note. One statement, both subqueries
 * aliased and qualified (`fgm`, `fc`, `up`), because Drizzle drops table qualification in a single-table projection.
 * Apart so a test can render its SQL.
 */
export function testerNoteDueQuery(userId: string, q: Reader = db) {
  return q.select({
    due: sql<boolean>`(
      exists (
        select 1 from ${flagGroupMembers} fgm
        join ${flyerCodes} fc on fc.group_id = fgm.group_id
        where fgm.user_id = ${userId}
      )
      and not exists (
        select 1 from ${userPrefs} up
        where up.user_id = ${userId} and up.tester_note_seen_at is not null
      )
    )`,
  }).from(sql`(select 1) as one`);
}

/**
 * Whether Home opens the note for this reader. Read per request, outside Home's cached payload: a flyer group's
 * membership moves no data stamp, so a cached answer could not see a reader added after the entry was stored. One
 * indexed EXISTS lookup; the spend below does retire the cache through the stamp trigger.
 */
export async function testerNoteDue(userId: string, now: Date = new Date()): Promise<boolean> {
  // The shop trial ends at launch, and the note promises a daily credit and a bonus still to come.
  if (launched(now)) return false;
  const rows = await testerNoteDueQuery(userId);
  return rows[0]?.due === true;
}

/**
 * Whether this request asks to preview the note AND may. Honoured for an admin alone (`isAdmin`, the check every `/admin`
 * page makes, here on the server); anyone else's param is ignored and Home draws as it always does. Read per request,
 * outside Home's cached payload, like `testerNoteDue`. A preview spends nothing: the component never calls the spend.
 */
export function testerNotePreviewRequested(userId: string, param: string | string[] | undefined): boolean {
  return param === TESTER_NOTE_PREVIEW.value && isAdmin(userId);
}

/**
 * Records the note as opened. Written ONLY while `tester_note_seen_at` is null: `user_prefs` carries the
 * `user_data_touch` stamp trigger (0123), which fires on any UPDATE, a no-op one included, so a second spend would
 * retire the reader's cached Home and `/decks` for nothing and move the first date. Apart so a test can render its SQL.
 */
export function spendTesterNoteWrite(userId: string, q: Writer = db) {
  return q
    .insert(userPrefs)
    .values({ userId, testerNoteSeenAt: sql`now()` })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: { testerNoteSeenAt: sql`now()` },
      setWhere: isNull(userPrefs.testerNoteSeenAt),
    })
    .returning({ seenAt: userPrefs.testerNoteSeenAt });
}

/** Opens the note for this reader, atomically: true only for the one call that stamped it. */
export async function spendTesterNote(userId: string): Promise<boolean> {
  return (await spendTesterNoteWrite(userId)).length === 1;
}
