// The collection's database reads, split out of `browse.ts` (2026-10-13) so that module stays
// free of the database: client components import its pure helpers (`cssUrl`, the filters and
// sorts), and while these reads lived beside them, drizzle-orm's core shipped to the browser on
// every route, with the Neon driver and the schema as lazy chunks behind it.
// `client-imports.test.ts` keeps it that way.
import { cache } from "react";
import { eq, sql } from "drizzle-orm";
import {
  aggregateCollection,
  attachPrices,
  startPriceRead,
  toListCards,
  type BrowseCard,
  type BrowseListCard,
  type RawCollectionRow,
} from "./browse";
import type { OwnedSetMeta } from "./set-filter";
import type { PrintingPrices } from "../cards/price-lookup";
import type { HeldCard } from "../cards/prices";
import { factsFor } from "../bracket/facts";
import type { CardBracketFlags } from "../bracket/flags-read";
import { recordSoftFailure } from "../cache/soft-failure";
import { perfRead } from "../perf/timing";
import { timePhase, type Phases } from "./rebuild-timing";
import type { Store } from "../stores/rows";
import type { OwnBothPairs, OwnBothRow } from "../combos/near-miss";
import { reportSurvived } from "../sentry/survived";

/**
 * Server query — joins collection_items × cards for the user, optionally narrowed to one
 * oracle id or to a list of them. Untested-query pattern (see recommend.ts / summary.ts): thin, logic-free SQL,
 * pure aggregation covered by tests above.
 *
 * Rooted in collection_items, so a card the user does not own yields no rows at all —
 * card-detail.ts falls those through to the catalog rather than reporting "no such card".
 */
export async function selectCollectionRows(
  userId: string,
  // A list, for the deck route, which needs ~99 of them in one pass. Never pass
  // an empty array: `inArray` with no values is a SQL error in some drivers and
  // a full scan in others, so callers guard on length.
  oracleId?: string | string[],
  /** A transaction to read inside (a commit reading the copies its own start just wrote); the shared pool otherwise. */
  runner?: Pick<typeof import("../../db").db, "select">,
): Promise<RawCollectionRow[]> {
  const db = runner ?? (await import("../../db")).db;
  const { collectionRowsQuery } = await import("./browse-rows-query");
  return collectionRowsQuery(db, userId, oracleId);
}

/**
 * Attach the stored bracket facts that are NOT on a card row: mass land denial, extra turns and
 * tutor.
 *
 * `game_changer` is already aggregated — it rides `cards` — so this asks only about
 * mass land denial, extra turns and tutor, which live in `card_bracket_flags`. One query for
 * the whole collection rather than one per card.
 *
 * NULL-SAFE BY OMISSION, in the one direction this is allowed to fail: a card with no
 * row carries none of the three, and a read that comes back empty leaves every card exactly
 * as `aggregateCollection` left it. The surface then draws fewer marks than it might
 * have, which is silence — never a claim that a card is clear.
 *
 * QUIET ON FAILURE, for the same reason and with the same shape as the availability
 * read on this page (`/collection/page.tsx`, "Quiet failure"). A mark is an annotation
 * on a list that is useful without it, so a flags outage costs the marks and must not
 * cost the collection: rejecting here would take the whole route down to hide four
 * glyphs. The cards come back exactly as they went in.
 */
export async function attachBracketFacts(
  cards: BrowseCard[],
  /**
   * The flags read, injected so this is testable without a database. `loadBrowseCards`
   * passes nothing and gets the real one — the seam exists because the alternative is
   * an untested attachment path, and deleting every line here would otherwise leave the
   * suite green while two of the three facts silently vanished from the list.
   */
  read?: (ids: readonly string[]) => Promise<Map<string, CardBracketFlags>>,
): Promise<BrowseCard[]> {
  const loadBracketFlags = read ?? (await import("../bracket/flags-read")).loadBracketFlags;
  const flags = await loadBracketFlags(cards.map((c) => c.oracleId)).catch((error) => {
    reportSurvived("collection.list-facts", error);
    recordSoftFailure();
    return null;
  });
  if (!flags) return cards;
  if (flags.size === 0) return cards;
  for (const card of cards) {
    // One assembly for every surface (`factsFor`), rather than a second copy of the rule
    // here: the ORDER is part of the contract — gameChanger, massLandDenial, extraTurns, tutor,
    // which is what the key lists and every surface draws — and two implementations of an
    // ordering is how it drifts. `gameChanger` is already on the card from the row query,
    // so it is re-derived from the list rather than re-read.
    const facts = factsFor(card.facts?.includes("gameChanger") ?? false, flags.get(card.oracleId));
    if (facts) card.facts = facts;
  }
  return cards;
}

/**
 * STATE 1 of combo awareness, for a batch of the fields route: each card asked about names the card it pairs with.
 *
 * Modelled on `attachBracketFacts` deliberately, down to the injected read: the alternative is
 * an untested attachment path, where deleting every line here leaves the suite green while the
 * clause silently vanishes from the list.
 *
 * DEGRADES TO SILENCE. A failed read leaves every card without a clause, which is the same
 * thing the absence of a combo looks like, and is the honest outcome — nothing here is load
 * bearing for choosing a card, and a list that refused to draw because Spellbook was
 * unreachable would be worse than one that says less.
 */
export async function attachComboPartners(
  userId: string,
  cards: BrowseCard[],
  read?: (args: { userId: string; oracleIds: readonly string[] }) => Promise<Map<string, Partner>>,
): Promise<BrowseCard[]> {
  if (cards.length === 0) return cards;
  const load = read ?? (await import("../combos/near-miss")).loadOwnBothPartners;
  const partners = await load({ userId, oracleIds: cards.map((c) => c.oracleId) }).catch((error) => {
    reportSurvived("collection.list-combo-partners", error);
    recordSoftFailure();
    return null;
  });
  if (partners) mark(cards, partners, (hit) => ({ oracleId: hit.partnerOracleId, name: hit.partnerName }));
  return cards;
}

type Partner = { partnerOracleId: string; partnerName: string; otherPartners?: number };

function mark<C extends { oracleId: string; comboPartner?: unknown; comboOtherPartners?: number }>(
  cards: C[],
  partners: ReadonlyMap<string, Partner>,
  partnerOf: (hit: Partner) => C["comboPartner"],
): void {
  if (partners.size === 0) return;
  for (const card of cards) {
    const hit = partners.get(card.oracleId);
    if (!hit) continue;
    card.comboPartner = partnerOf(hit);
    if (hit.otherPartners) card.comboOtherPartners = hit.otherPartners;
  }
}

/**
 * The same marks on the WHOLE list, from its saved pairs and the reader's decks as they are now. Run on every visit's
 * read of the list, after the cache: "you own both" means no single deck holds both, so a deck write moves it, and the saved
 * list must not turn on a deck. One small read (3ms on staging at 200 pieces and 30 decks), and none for a reader who owns no pair.
 *
 * Degrades to silence, as the batch's does.
 */
export async function markComboPartners(
  userId: string,
  cards: BrowseListCard[],
  rows: readonly OwnBothRow[],
  read?: (userId: string, rows: readonly OwnBothRow[]) => Promise<Map<string, Partner>>,
): Promise<void> {
  if (rows.length === 0) return;
  const load = read ?? (await import("../combos/near-miss")).loadUnassembledPartners;
  // Runs after the cache, on a list already read, so a failure has nothing it could be stored in.
  const partners = await load(userId, rows).catch((error) => /* not a fallback: nothing is stored after this */ {
    reportSurvived("collection.list-own-both", error);
    return null;
  });
  if (partners) mark(cards, partners, (hit) => ({ name: hit.partnerName }));
}

/** The whole collection's own-both pairs, deck-free. A failed read is no pairs, recorded so the list is not stored. */
async function loadPairs(userId: string): Promise<OwnBothPairs> {
  try {
    return await (await import("../combos/near-miss")).loadOwnBothPairs(userId);
  } catch (error) {
    reportSurvived("collection.list-pairs", error);
    recordSoftFailure();
    return { rows: [], pairCount: 0 };
  }
}

async function loadTokens(userId: string, store: Store): Promise<BrowseListCard[]> {
  // The import and the read both sit inside the guard: either failing leaves the cards and marks the list unstorable.
  try {
    return await (await import("../tokens/list-cards")).loadTokenListCards(userId, store);
  } catch (error) {
    reportSurvived("collection.list-tokens", error);
    recordSoftFailure();
    return [];
  }
}

export const loadBrowseCards = cache(async function loadBrowseCards(
  userId: string,
  /** The price read, injected for tests, as `attachBracketFacts`' flags read is. */
  readPrices?: (cards: readonly HeldCard[], store: Store) => Promise<Map<string, PrintingPrices>>,
  /** The reader's store (store preference): every card's figure and the Price sort read from it alone. */
  store: Store = "manapool",
  /** Filled with each phase's milliseconds, for the rebuild's log line. Left out, nothing is timed. */
  phases?: Phases,
  // `comboPairs` is handed back beside the cards and never drawn on them here: which pairs a deck holds is the request's
  // own read (`markComboPartners`).
): Promise<{ cards: BrowseListCard[]; pricesFailed: boolean; comboPairs: OwnBothPairs }> {
  // THE TOKENS THE READER HOLDS (task 8.12, PR 4), read beside the cards and appended after them: `kind: "token"` rows
  // over the effective totals. QUIET ON FAILURE like the facts, and never cached (`recordSoftFailure`): a list that
  // lost its tokens must not be stored as the reader's whole collection.
  const tokenRows = loadTokens(userId, store);
  // Spans for the miss-path breakdown (PERF_TIMING=1 only; a pass-through otherwise).
  const aggregated = aggregateCollection(await timePhase(phases, "rows", () => perfRead("browse.rows", () => selectCollectionRows(userId))));
  // STARTED BEFORE THE TWO PASSES AND AWAITED AFTER THEM, keyed on the cards of the snapshot just
  // read rather than on the user: a second read of the collection could see a card this one does
  // not, or miss one it has, and that card would ship silent and be cached so. A failure is
  // reported rather than swallowed, because the page says so (F1) and the list must not be cached.
  // Resolved here, outside any catch: an import that fails throws out of this function as it always did.
  const loadPrices: (cards: readonly HeldCard[], store: Store) => Promise<Map<string, PrintingPrices>> =
    readPrices ?? (await import("../cards/prices")).loadHeldPrintingPrices;
  const prices = startPriceRead(aggregated, (held) => timePhase(phases, "prices", () => perfRead("browse.prices", () => loadPrices(held, store))));
  // Beside each other: the facts pass writes the cards and the pairs read touches none of them.
  const [withFacts, comboPairs] = await Promise.all([
    timePhase(phases, "bracket", () => perfRead("browse.bracketFacts", () => attachBracketFacts(aggregated))),
    timePhase(phases, "combos", () => perfRead("browse.combos", () => loadPairs(userId))),
  ]);
  const read = await timePhase(phases, "pricesWait", () => perfRead("browse.pricesWait", () => prices));
  const cards = toListCards(withFacts);
  attachPrices(withFacts, cards, read);
  return { cards: [...cards, ...(await tokenRows)], pricesFailed: read === null, comboPairs };
});

/**
 * THE FIELDS ROUTE'S READ: the list cards for the named oracle ids only, built by the same
 * passes as `loadBrowseCards` (rows, aggregate, bracket facts, combo partners, `toListCards`) over
 * the rows of those cards alone. An id the reader does not hold has no row and no card. Never
 * called with an empty list (`inArray` of nothing is a driver-dependent error).
 *
 * NO PRICE READ: the fields route answers `COLLECTION_DRAW_KEYS` and the art caption, and a price
 * is none of those. The whole-list read pays for prices because the list ships them.
 *
 * Why it exists: the route used to read the whole cached list per batch, and a miss rebuilt the
 * reader's entire collection ~50 times a visit at 10k items.
 */
export async function loadBrowseCardsFor(userId: string, oracleIds: readonly string[]): Promise<BrowseListCard[]> {
  if (oracleIds.length === 0) return [];
  const aggregated = aggregateCollection(await selectCollectionRows(userId, [...oracleIds]));
  const withFacts = await attachBracketFacts(aggregated);
  return toListCards(await attachComboPartners(userId, withFacts));
}

/**
 * Server query — the `sets` catalog rows for the sets this user owns, for the
 * Set ▾ panel's names and release-date ordering (#86).
 *
 * Same untested-query pattern as above: an inner join over the user's distinct
 * owned set codes, no logic. A code with no `sets` row simply does not come
 * back; buildSetOptions falls the option back to the uppercased code.
 */
export const loadOwnedSetMeta = cache(async function loadOwnedSetMeta(
  userId: string,
): Promise<OwnedSetMeta[]> {
  const { db } = await import("../../db");
  const { collectionItems, sets } = await import("../../db/schema");
  const rows = await db
    .selectDistinct({ code: sets.code, name: sets.name, releasedAt: sets.releasedAt })
    .from(collectionItems)
    // set_code is stored lowercase on both sides since 0008; lower() keeps a row
    // written by an older build from dropping out of the join.
    .innerJoin(sets, eq(sets.code, sql`lower(${collectionItems.setCode})`))
    .where(eq(collectionItems.userId, userId));
  return rows;
});

