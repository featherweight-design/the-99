import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { userPrefs } from "../../db/schema";

type Writer = Pick<typeof db, "insert" | "update">;

/**
 * The page tours and their catch-ups (walkthroughs plan `2026-11-29-walkthroughs.md`, decisions 16 to 18). Each tour,
 * and each stop that can play later as a catch-up, has its own nullable `user_prefs` column, written once while null.
 */

/** The five page tours. Commanders' is discovery r4's (`design_handoff_the99_discovery_onboarding/r4/`). */
export type PageTour = "collection" | "deck" | "friends" | "friendPage" | "commanders";
/** The stops that can play alone later, once their tour is spent (decision 17). */
export type CatchUpStop = "pods" | "friendDecks" | "friendSpares" | "collectionUpdate";
/** What a spend claims: a tour, or a catch-up stop playing alone. */
export type PageTourKey = PageTour | CatchUpStop;

const FIELD = {
  collection: "collectionTourSeenAt",
  deck: "deckTourSeenAt",
  friends: "friendsTourSeenAt",
  friendPage: "friendPageTourSeenAt",
  commanders: "commandersTourSeenAt",
  pods: "podsStopSeenAt",
  friendDecks: "friendDecksStopSeenAt",
  friendSpares: "friendSparesStopSeenAt",
  collectionUpdate: "collectionUpdateStopSeenAt",
} as const satisfies Record<PageTourKey, keyof typeof userPrefs.$inferSelect>;

type Field = (typeof FIELD)[PageTourKey];

/** The catch-up stops each tour can show, so a spend stamps only marks its own tour carries. */
export const CATCH_UP_STOPS: Record<PageTourKey, readonly CatchUpStop[]> = {
  collection: ["collectionUpdate"],
  deck: [],
  friends: ["pods"],
  friendPage: ["friendDecks", "friendSpares"],
  commanders: [],
  pods: [],
  friendDecks: [],
  friendSpares: [],
  collectionUpdate: [],
};

/** The tour a catch-up stop belongs to. */
export const TOUR_OF: Record<CatchUpStop, PageTour> = {
  pods: "friends",
  friendDecks: "friendPage",
  friendSpares: "friendPage",
  collectionUpdate: "collection",
};

export type PageToursSeen = Record<PageTourKey, Date | null>;

const KEYS = Object.keys(FIELD) as PageTourKey[];
const TOURS = new Set<PageTourKey>(["collection", "deck", "friends", "friendPage", "commanders"]);

export function isPageTourKey(value: unknown): value is PageTourKey {
  return typeof value === "string" && (KEYS as string[]).includes(value);
}

function isCatchUp(key: PageTourKey): key is CatchUpStop {
  return !TOURS.has(key);
}

/** Whether a catch-up stop is owed: its tour is spent and the stop's own mark is still null (decision 17). Pure. */
export function catchUpOwed(seen: PageToursSeen, stop: CatchUpStop): boolean {
  return seen[TOUR_OF[stop]] !== null && seen[stop] === null;
}

/** When each tour and catch-up was spent for this reader, in one select. No row reads as never for every tour and catch-up. */
export async function readPageTours(userId: string): Promise<PageToursSeen> {
  const columns = Object.fromEntries(KEYS.map((key) => [key, userPrefs[FIELD[key]]])) as {
    [K in PageTourKey]: (typeof userPrefs)[(typeof FIELD)[K]];
  };
  const rows = await db.select(columns).from(userPrefs).where(eq(userPrefs.userId, userId)).limit(1);
  const row = rows[0];
  return Object.fromEntries(KEYS.map((key) => [key, row?.[key] ?? null])) as PageToursSeen;
}

/**
 * Spends a tour and stamps the catch-up stops it showed (decision 18), in one statement so the two never part. Every
 * column keeps its first date (`coalesce`), and the update runs only while one of them is still null: `user_prefs`
 * carries the `user_data_touch` stamp trigger (0123), which fires on any UPDATE, a no-op one included, so a repeat
 * spend would otherwise retire the reader's cached Home and `/decks` for nothing. `claimed` is true only from the
 * statement that set the tour's mark: `now()` is the statement's own transaction time, so the column equals it only
 * when this write filled it. A retake that stamps a stop returns `claimed: false`. Apart so a test can render its SQL.
 */
export function spendTourWrite(userId: string, tour: PageTour, stops: readonly CatchUpStop[], q: Writer = db) {
  const fields: Field[] = [FIELD[tour], ...stops.map((stop) => FIELD[stop])];
  const column = userPrefs[FIELD[tour]];
  return q
    .insert(userPrefs)
    .values({ userId, ...Object.fromEntries(fields.map((field) => [field, sql`now()`])) })
    .onConflictDoUpdate({
      target: userPrefs.userId,
      set: Object.fromEntries(fields.map((field) => [field, sql`coalesce(${userPrefs[field]}, now())`])),
      setWhere: or(...fields.map((field) => isNull(userPrefs[field]))),
    })
    .returning({ claimed: sql<boolean>`${column} = now()` });
}

/**
 * Claims a catch-up stop playing alone: an update, never an insert, written only while its tour is spent and its own
 * mark is null (decision 17), so a catch-up can never suppress a stop its tour has not yet carried. Returns a row only
 * from the write that set the mark. Apart so a test can render its SQL.
 */
export function claimCatchUpWrite(userId: string, stop: CatchUpStop, q: Writer = db) {
  const column = userPrefs[FIELD[stop]];
  return q
    .update(userPrefs)
    .set({ [FIELD[stop]]: sql`now()` })
    .where(and(eq(userPrefs.userId, userId), isNotNull(userPrefs[FIELD[TOUR_OF[stop]]]), isNull(column)))
    .returning({ seenAt: column });
}

/**
 * Spends a tour (or a catch-up) for this reader and stamps the catch-up stops it showed. True only for the one call
 * that wrote the key's mark: a second tab, an earlier visit or a retake gets false. Stops the key cannot show are
 * refused, since the list arrives from the client.
 */
export async function spendPageTour(
  userId: string,
  key: PageTourKey,
  stopsShown: readonly CatchUpStop[],
  q: Writer = db,
): Promise<boolean> {
  const allowed = CATCH_UP_STOPS[key];
  const stops = [...new Set(stopsShown)];
  if (stops.some((stop) => !allowed.includes(stop))) throw new Error(`spendPageTour: a stop ${key} cannot show`);
  if (isCatchUp(key)) return (await claimCatchUpWrite(userId, key, q)).length === 1;
  const [row] = await spendTourWrite(userId, key, stops, q);
  return row?.claimed === true;
}
