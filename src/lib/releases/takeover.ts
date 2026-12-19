/**
 * The release-day takeover (Set release R13, rules T1–T6; readiness C28): who gets it, what it draws, and its seen state.
 *
 * Once per reader per release, on any device: the release's code goes into `user_prefs.releases_seen` in the same call
 * that hands the takeover out (`claimTakeover`), so a reader who closes the app mid-animation does not get it again. The write is append-only and runs only
 * when it adds the code (`user_prefs` carries the `user_data_touch` trigger, as `spendMomentWrite` explains).
 */

import { eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { userPrefs } from "../../db/schema";
import { releaseCopy } from "../copy/release";
import { loadReleaseColourFits } from "./fits";
import { heroCards, heroQuery, type HeroCard, type HeroRow } from "./page";
import type { ReleaseRecord } from "./records";
import type { ReleaseThemeId } from "./themes";

type Reader = Pick<typeof db, "execute">;
type Writer = Pick<typeof db, "insert">;

/** What the takeover draws. `cards` is null when a hero printing is missing: the takeover then stands on its text. */
export type ReleaseTakeoverView = {
  code: string;
  name: string;
  theme: ReleaseThemeId;
  line: string;
  cards: [HeroCard, HeroCard, HeroCard] | null;
  /** The headliner's art, blurred behind everything. */
  art: string | null;
};

/**
 * Whether this reader has the Releases kind on (it is default on, so it is off only when declined). The caller has
 * already checked the flag and the day.
 */
export async function releasesKindOn(userId: string, q: Pick<typeof db, "select"> = db): Promise<boolean> {
  const rows = await q
    .select({ declined: userPrefs.feedKindsDeclined })
    .from(userPrefs)
    .where(eq(userPrefs.userId, userId))
    .limit(1);
  return !(rows[0]?.declined ?? []).includes("release");
}

/**
 * Claims the takeover for this reader: records the release as seen and answers true only when THIS call added it. The
 * write decides, so two app opens racing on two devices get it once between them (T1), and a takeover is never shown
 * unrecorded.
 */
export async function claimTakeover(userId: string, record: ReleaseRecord, q: Writer = db): Promise<boolean> {
  const rows = await markReleaseSeenWrite(userId, record.code, q).returning({ userId: userPrefs.userId });
  return rows.length > 0;
}

/** The takeover's view for a release: the hero's cards, the headliner's art, and Home's line for this reader. */
export async function loadTakeoverView(userId: string, record: ReleaseRecord, q: Reader = db): Promise<ReleaseTakeoverView> {
  const [heroRows, fits, decks] = await Promise.all([
    q.execute(heroQuery(record)).then((r) => (r as unknown as { rows: HeroRow[] }).rows),
    loadReleaseColourFits(userId, record.codes, q),
    q.execute(sql`select count(*)::int as n from precons where lower(set_code) = any(${sql.param([...record.codes])}::text[]) and twin_of is null`)
      .then((r) => (r as unknown as { rows: { n: number }[] }).rows[0]?.n ?? 0),
  ]);
  const cards = heroCards(record, heroRows);
  return {
    code: record.code,
    name: record.name,
    theme: record.theme,
    line: releaseCopy.home.line(fits.length, decks),
    cards,
    art: cards?.[1].art ?? null,
  };
}

/** Records the release's takeover as seen. Append-only; writes only when it adds the code. */
export function markReleaseSeenWrite(userId: string, code: string, q: Writer = db) {
  return q
    .insert(userPrefs)
    .values({ userId, releasesSeen: [code] })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: { releasesSeen: sql`array(select distinct unnest(${userPrefs.releasesSeen} || excluded.releases_seen))` },
      setWhere: sql`not (excluded.releases_seen <@ ${userPrefs}.releases_seen)`,
    });
}

/**
 * Whether a browser's local date can be today somewhere: within a day of the server's UTC date (zones run UTC−12 to
 * UTC+14). A date further out is a wrong clock or a forged call, and gets no takeover (and so marks nothing seen early).
 */
export function plausibleLocalDate(localDate: string, now: Date): boolean {
  const at = Date.parse(`${localDate}T00:00:00Z`);
  if (Number.isNaN(at)) return false;
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.abs(at - today) <= 24 * 60 * 60 * 1000;
}
