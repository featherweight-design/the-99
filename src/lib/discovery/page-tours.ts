import { eq, isNull, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { userPrefs } from "../../db/schema";

type Writer = Pick<typeof db, "insert">;

/**
 * The page tours and their catch-ups (walkthroughs plan `2026-11-29-walkthroughs.md`, decisions 16 to 18). Each tour,
 * and each stop that can play later as a catch-up, has its own nullable `user_prefs` column, written once while null.
 */

/** The four page tours. */
export type PageTour = "collection" | "deck" | "friends" | "friendPage";
/** The stops that can play alone later, once their tour is spent (decision 17). */
export type CatchUpStop = "pods" | "friendDecks" | "friendSpares";
/** What a spend claims: a tour, or a catch-up stop playing alone. */
export type PageTourKey = PageTour | CatchUpStop;

const FIELD = {
  collection: "collectionTourSeenAt",
  deck: "deckTourSeenAt",
  friends: "friendsTourSeenAt",
  friendPage: "friendPageTourSeenAt",
  pods: "podsStopSeenAt",
  friendDecks: "friendDecksStopSeenAt",
  friendSpares: "friendSparesStopSeenAt",
} as const satisfies Record<PageTourKey, keyof typeof userPrefs.$inferSelect>;

type Field = (typeof FIELD)[PageTourKey];

/** The catch-up stops each tour can show, so a spend stamps only marks its own tour carries. */
export const CATCH_UP_STOPS: Record<PageTourKey, readonly CatchUpStop[]> = {
  collection: [],
  deck: [],
  friends: ["pods"],
  friendPage: ["friendDecks", "friendSpares"],
  pods: [],
  friendDecks: [],
  friendSpares: [],
};

/** The tour a catch-up stop belongs to. */
export const TOUR_OF: Record<CatchUpStop, PageTour> = {
  pods: "friends",
  friendDecks: "friendPage",
  friendSpares: "friendPage",
};

export type PageToursSeen = Record<PageTourKey, Date | null>;

const KEYS = Object.keys(FIELD) as PageTourKey[];

export function isPageTourKey(value: unknown): value is PageTourKey {
  return typeof value === "string" && (KEYS as string[]).includes(value);
}

/** Whether a catch-up stop is owed: its tour is spent and the stop's own mark is still null (decision 17). Pure. */
export function catchUpOwed(seen: PageToursSeen, stop: CatchUpStop): boolean {
  return seen[TOUR_OF[stop]] !== null && seen[stop] === null;
}

/** When each tour and catch-up was spent for this reader, in one select. No row reads as never for all seven. */
export async function readPageTours(userId: string): Promise<PageToursSeen> {
  const rows = await db
    .select({
      collection: userPrefs.collectionTourSeenAt,
      deck: userPrefs.deckTourSeenAt,
      friends: userPrefs.friendsTourSeenAt,
      friendPage: userPrefs.friendPageTourSeenAt,
      pods: userPrefs.podsStopSeenAt,
      friendDecks: userPrefs.friendDecksStopSeenAt,
      friendSpares: userPrefs.friendSparesStopSeenAt,
    })
    .from(userPrefs)
    .where(eq(userPrefs.userId, userId))
    .limit(1);
  const row = rows[0];
  return Object.fromEntries(KEYS.map((key) => [key, row?.[key] ?? null])) as PageToursSeen;
}

/**
 * Claims a tour or a catch-up. Written ONLY while its column is null: `user_prefs` carries the `user_data_touch` stamp
 * trigger (0123), which fires on any UPDATE, a no-op one included, so a second spend would otherwise retire the
 * reader's cached Home and `/decks` for nothing, and would move the first date. Returns a row only from the write that
 * set the mark. Apart so a test can render its SQL.
 */
export function claimPageTourWrite(userId: string, key: PageTourKey, q: Writer = db) {
  const field: Field = FIELD[key];
  const column = userPrefs[field];
  return q
    .insert(userPrefs)
    .values({ userId, [field]: sql`now()` })
    .onConflictDoUpdate({ target: userPrefs.userId, set: { [field]: sql`now()` }, setWhere: isNull(column) })
    .returning({ seenAt: column });
}

/**
 * Stamps the catch-up stops a tour showed (decision 18), each keeping its first date (`coalesce`). The update runs only
 * while at least one of them is null, for the stamp trigger above, so a retake that plays a stop it already stamped
 * writes nothing. Separate from the claim because a retake stamps a stop without claiming its spent tour.
 */
export function stampStopsWrite(userId: string, stops: readonly CatchUpStop[], q: Writer = db) {
  if (stops.length === 0) throw new Error("stampStopsWrite: no stops");
  const fields = stops.map((stop) => FIELD[stop]);
  return q
    .insert(userPrefs)
    .values({ userId, ...Object.fromEntries(fields.map((field) => [field, sql`now()`])) })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: Object.fromEntries(fields.map((field) => [field, sql`coalesce(${userPrefs[field]}, now())`])),
      setWhere: or(...fields.map((field) => isNull(userPrefs[field]))),
    });
}

/**
 * Spends a tour (or a catch-up) for this reader and stamps the catch-up stops it showed. `claimed` is true only for
 * the one call that wrote the key's mark: a second tab, or an earlier visit, gets false and keeps the tour closed.
 * Stops the key cannot show are refused, since the list arrives from the client.
 */
export async function spendPageTour(
  userId: string,
  key: PageTourKey,
  stopsShown: readonly CatchUpStop[],
): Promise<boolean> {
  const allowed = CATCH_UP_STOPS[key];
  const stops = [...new Set(stopsShown)];
  if (stops.some((stop) => !allowed.includes(stop))) throw new Error(`spendPageTour: a stop ${key} cannot show`);
  const [claim] = await Promise.all([
    claimPageTourWrite(userId, key),
    stops.length > 0 ? stampStopsWrite(userId, stops) : null,
  ]);
  return claim.length === 1;
}
