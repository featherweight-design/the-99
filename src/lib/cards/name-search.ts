import { isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { cards, printings } from "../../db/schema";
import { foldName, straightQuotes } from "./fold-name";
import { nameLike } from "./name-like";

/**
 * The card-name match every search box shares: the oracle name, or a Secret Lair flavor name
 * (#467), as a case-insensitive substring. Substring rather than prefix on purpose: "gravetide"
 * must find "Muldrotha, the Gravetide". Returns null for a query too short or too long to run.
 *
 * Only the MATCH. Each caller adds its own filters (legality, identity, ownership) and its own
 * limit, because a deck's search and the collection's are different questions over one name
 * match.
 */
export function nameSearch(query: string): {
  /** The flavor names this query caught, one row per card; join it on `oracleId`. */
  flavorHits: ReturnType<typeof flavorHitsFor>;
  /** The WHERE clause: the name matched, or a flavor name did. */
  where: SQL;
  /** The flavor name to show beside a row, or null when the row's own name matched. */
  shownFlavor: (name: string, flavorName: string | null) => string | null;
  /**
   * How well the NAME matched, for a caller that orders best first (card search, handoff G3): 0 when it starts
   * with the query, 1 when a word in it does (after a space, a hyphen or a slash), 2 for any other match,
   * a flavor-name-only match included. The other callers order by name and do not read it.
   */
  rank: SQL<number>;
} | null {
  // As the catalog writes it: a phone types a curly apostrophe, and no catalog name has one.
  const q = straightQuotes(query.trim());
  if (q.length < 2 || q.length > 100) return null;
  // The query string is parameterized (no SQL injection risk); escaping stops
  // user-typed %/_/\ from acting as LIKE wildcards and changing match behavior.
  const escaped = q.replace(/[\\%_]/g, (m) => `\\${m}`);
  const flavorHits = flavorHitsFor(q);
  const folded = foldName(q);
  return {
    flavorHits,
    // A player typing the name off the front of a Secret Lair card is typing the only
    // name that card shows them, so the flavor name is a first-class way in.
    where: or(nameLike(cards.name, q), isNotNull(flavorHits.flavorName))!,
    // Dropped when the title itself matched: the flavor name is there to explain a row
    // whose name does not contain what the player typed, and nothing else.
    shownFlavor: (name, flavorName) => (foldName(name).includes(folded) ? null : flavorName),
    rank: sql<number>`case
      when ${cards.name} ilike ${`${escaped}%`} then 0
      when ${cards.name} ilike ${`% ${escaped}%`} or ${cards.name} ilike ${`%-${escaped}%`}
        or ${cards.name} ilike ${`%/${escaped}%`} then 1
      else 2
    end`,
  };
}

/**
 * One row per card rather than per printing: a card can have several renamed printings and one
 * row each would multiply the result list.
 *
 * Resolved once, ahead of the scan, rather than as a correlated subquery: the select list and the
 * WHERE clause both need it, and correlated it would be evaluated per candidate card, twice over.
 * Only a few hundred printings have a flavor name at all, and the partial index means this reads
 * those and nothing else.
 */
function flavorHitsFor(query: string) {
  return db
    .select({
      oracleId: printings.oracleId,
      flavorName: sql<string>`min(${printings.flavorName})`.as("flavor_name"),
    })
    .from(printings)
    .where(nameLike(printings.flavorName, query))
    .groupBy(printings.oracleId)
    .as("flavor_hits");
}
