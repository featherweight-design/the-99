import { isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { checkInState, creditGrants, flagGroupMembers, flagGroups, flyerCodes, userPrefs } from "../../db/schema";
import { isAdmin } from "../admin/access";
import { modelOwnerUserId } from "../model/allowance";
import { launchNoteOpen } from "./launch";
import { LAUNCH_NOTE_PREVIEW } from "./launch-note-preview";
import { launchBonus } from "./rule";

/** The launch note as this reader sees it: their own bonus so far, and whether their own free credit becomes weekly. */
export type LaunchNoteFacts = { bonus: number; weekly: boolean };

/**
 * The launch note's facts, one row. Due once per account, for one that was here before (a first Home load or a credit lot
 * older than `quiet`), and never on the visit that showed the testers' note or the first-run tour: `quiet` keeps it 12 hours clear of either.
 * `keeps`: a group of theirs sets its own free credits. A shop code's group does not count: its trial ends with launch.
 * Every subquery is aliased and qualified, because Drizzle drops table qualification in a single-table projection. Apart so a
 * test can render its SQL.
 */
export function launchNoteQuery(userId: string, now: Date) {
  const quiet = sql`${new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString()}`;
  return sql`
    select
      (
        (exists (select 1 from ${checkInState} ci where ci.user_id = ${userId} and ci.first_seen_at < ${quiet}::timestamp)
          or exists (select 1 from ${creditGrants} cg where cg.user_id = ${userId} and cg.created_at < ${quiet}::timestamp))
        and not exists (
          select 1 from ${userPrefs} up
          where up.user_id = ${userId}
            and (up.launch_note_seen_at is not null or up.tester_note_seen_at > ${quiet}::timestamptz or up.tour_seen_at > ${quiet}::timestamptz)
        )
      ) as due,
      coalesce((select ci.visit_days from ${checkInState} ci where ci.user_id = ${userId}), 0)::int as visit_days,
      exists (
        select 1 from ${flagGroupMembers} m
        join ${flagGroups} g on g.id = m.group_id
        where m.user_id = ${userId} and g.daily_allowance is not null
          and not exists (select 1 from ${flyerCodes} fc where fc.group_id = g.id)
      ) as keeps`;
}

/**
 * The note for this reader, or null when it does not open. It goes by the date alone (`launch.ts`), not the switch: it is the
 * notice BEFORE the switch turns on. Outside its week nothing is read. Per request, outside Home's cached payload.
 */
export async function readLaunchNote(userId: string, now: Date = new Date(), preview = false): Promise<LaunchNoteFacts | null> {
  if (!preview && !launchNoteOpen(now)) return null;
  const { rows } = await db.execute<{ due: boolean; visit_days: number; keeps: boolean }>(launchNoteQuery(userId, now));
  const row = rows[0];
  if (!row || (!preview && row.due !== true)) return null;
  return { bonus: launchBonus(Number(row.visit_days)), weekly: preview || (row.keeps !== true && modelOwnerUserId() !== userId) };
}

/** An admin's `?preview=launch-note`; anyone else's is ignored. A preview claims nothing. */
export function launchNotePreviewRequested(userId: string, param: string | string[] | undefined): boolean {
  return param === LAUNCH_NOTE_PREVIEW.value && isAdmin(userId);
}

/** Records the note as opened, ONLY while the column is null: `user_prefs`' stamp trigger fires on a no-op update too. Apart so a test can render its SQL. */
export function spendLaunchNoteWrite(userId: string, q: Pick<typeof db, "insert"> = db) {
  return q
    .insert(userPrefs)
    .values({ userId, launchNoteSeenAt: sql`now()` })
    .onConflictDoUpdate({ target: userPrefs.userId, set: { launchNoteSeenAt: sql`now()` }, setWhere: isNull(userPrefs.launchNoteSeenAt) })
    .returning({ seenAt: userPrefs.launchNoteSeenAt });
}

/** Opens the note for this reader, atomically: true only for the one call that stamped it. */
export async function spendLaunchNote(userId: string): Promise<boolean> {
  return (await spendLaunchNoteWrite(userId)).length === 1;
}
