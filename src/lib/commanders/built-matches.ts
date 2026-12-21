import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, collectionItems, decks } from "../../db/schema";
import { escapeLike } from "../discovery/candidates";
import { assignDiscoverySlugs } from "../discovery/slugs";
import { loadBuiltCommanderIds } from "../decks/built";

// A commander the player has already built a deck around is in neither list: For you lists owned
// commanders not yet built, Discover lists unowned ones not yet built. Its page still opens (Hugh,
// 2026-12-21: Asmoranomardicadaistinaculdacar, built but never owned, was unreachable from both), so a
// search that names it says why it is missing and opens that page. Kept beside `hidden-matches.ts` and
// for its reason: only the lists' server actions and the detail page's resolver reach this module.

/** The most built name matches one lookup answers, the cap `loadOwnedHiddenNameMatches` holds. */
const BUILT_MATCH_LIMIT = 200;

/**
 * The commanders this player has built a deck around whose name contains `query`, by name. Either half
 * of a pair counts, as `notBuiltBy` counts it. With `ownedOnly`, only those in the reader's collection:
 * For you's half of the question, since an unowned one was never its to list. Null past the cap.
 */
export async function loadBuiltNameMatches(
  userId: string,
  query: string,
  opts: { ownedOnly: boolean },
): Promise<{ oracleId: string; name: string }[] | null> {
  const rows = await builtNameQuery(userId, query, opts);
  return rows.length > BUILT_MATCH_LIMIT ? null : rows;
}

/** The statement `loadBuiltNameMatches` runs, apart so a test can read the SQL it emits. */
export function builtNameQuery(userId: string, query: string, opts: { ownedOnly: boolean }) {
  // Either half of a pair helms its deck (`notBuiltBy`). Ownership is an `exists` on the reader's
  // `collection_items`, never a join: a commander held in several printings has a row for each.
  const helms = or(eq(decks.commanderOracleId, cards.oracleId), eq(decks.partnerOracleId, cards.oracleId));
  const owned = sql`exists (select 1 from ${collectionItems} ci where ci.user_id = ${userId} and ci.oracle_id = ${cards}.oracle_id)`;
  return db
    .selectDistinct({ oracleId: cards.oracleId, name: cards.name })
    .from(cards)
    .innerJoin(decks, and(eq(decks.userId, userId), helms))
    .where(and(ilike(cards.name, `%${escapeLike(query)}%`), opts.ownedOnly ? owned : undefined))
    .orderBy(cards.name)
    .limit(BUILT_MATCH_LIMIT + 1);
}

/**
 * Every commander this player has built around, with the slug its page opens at. The slugs are assigned
 * over the whole built set, keyed on oracle id (`assignDiscoverySlugs`), so a match and the resolver agree
 * whichever ids were asked about: a set narrower than the resolver's would hand a duplicate name the slug
 * of the commander beside it.
 *
 * Only reached once the persisted scores missed (`resolveCommanderSlug`). The store's rankable window
 * leaves built rows out, so a ranked list never draws a built commander; its slug space is this set's
 * own. Two different commanders sharing one name across the two spaces would resolve to whichever is
 * asked first (the store): accepted, since card names are unique per oracle id.
 */
export async function loadBuiltSlugRows(userId: string): Promise<{ oracleId: string; slug: string }[]> {
  // "Built" means what the lists' classifier means by it: either half of a pair (`loadBuiltCommanderIds`).
  const ids = [...(await loadBuiltCommanderIds(userId))];
  if (ids.length === 0) return [];
  const named = await db
    .select({ oracleId: cards.oracleId, name: cards.name })
    .from(cards)
    .where(inArray(cards.oracleId, ids));
  return assignDiscoverySlugs(named).map(({ oracleId, slug }) => ({ oracleId, slug }));
}

/** The slug each of `oracleIds` opens at, for those the player has built around. */
export async function loadBuiltSlugs(userId: string, oracleIds: string[]): Promise<Map<string, string>> {
  if (oracleIds.length === 0) return new Map();
  const wanted = new Set(oracleIds);
  const rows = await loadBuiltSlugRows(userId);
  return new Map(rows.filter((r) => wanted.has(r.oracleId)).map((r) => [r.oracleId, r.slug]));
}
