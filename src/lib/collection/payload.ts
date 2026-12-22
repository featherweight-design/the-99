// `/collection`'s cached list, read by the page. `/api/collection-fields` no longer reads it: it
// reads only the ids a batch names (`loadBrowseCardsFor`), because a miss here rebuilds the whole
// collection and the client asks ~50 times a visit.
//
// The heaviest read on the page by an order of magnitude, which is why it is the one cached across visits.
//
// PRICES RIDE THIS ENTRY, and a price refresh retires it: `seed-prices` stamps
// `catalog_refreshes` after its commit (`stampCatalogRefresh`), and the cache puts that
// catalog generation in every key, so the next read after a refresh is a miss. A list whose price
// read FAILED is served and never stored: the loader throws it past `unstable_cache`, which stores
// nothing for a throw, and it is caught here, so the next visit asks again rather than reading
// `Prices didn't load` until the catalog moves.
import { watchSoftFailures } from "../cache/soft-failure";
import { cacheForCollection } from "../cache/collection-cache";
import { type BrowseListCard } from "./browse";
import { loadBrowseCards, markComboPartners } from "./browse-read";
import type { OwnBothPairs } from "../combos/near-miss";
import type { Store } from "../stores/rows";
import { logRebuild, poolSnapshot, type Phases, type RebuildSource } from "./rebuild-timing";
import { packJson, unpackJson } from "../cache/packed";
import { packCollection, unpackCollection } from "./packed-list";

/**
 * A list built on a read that FELL BACK, carried out unstored: the prices read failed, or a quiet read (the bracket
 * facts behind the quick chips' bits, the own-both pairs behind the marks and the pair count) recorded a soft failure. The data
 * cache stores nothing for a throw, so the next visit rebuilds instead of serving the gap for a day.
 */
class NotStored extends Error {
  constructor(
    readonly cards: BrowseListCard[],
    readonly comboPairs: OwnBothPairs,
    readonly pricesFailed: boolean,
  ) {
    super("collection list not stored");
  }
}

/**
 * `comboPairCount` is the Two-card combos chip's figure: the collection's distinct own-both pairs. It is not per
 * card, so it rides this entry beside the cards (the fields route cannot carry it). It counts pairs a deck holds too,
 * so no deck write moves it.
 */
export type CollectionList = { cards: BrowseListCard[]; pricesFailed: boolean; comboPairCount: number };

// The entry is keyed on the reader's own counter for what they OWN (`cache/collection-cache.ts`), so the write that
// changes a card, a token or an art pick retires it and nothing else does. NO DECK: which pairs a deck holds both pieces
// of is read on every visit (`markComboPartners`), after the cache.

/**
 * `store` is the reader's store (store preference): the list's figures and its Price sort are read from it alone, and
 * it joins the key so a store switch never serves the other store's entry.
 */
export async function loadCollectionList(
  userId: string,
  store: Store = "manapool",
  /** Who asked: a write's `after()` warm, or a reader's visit. The rebuild's log line says it, and a warm draws no combo marks. */
  source: RebuildSource = "visit",
  /** The reader's resolved switches, for a caller inside `after()`, where the request's own cannot be read. */
  env?: NodeJS.ProcessEnv,
): Promise<CollectionList> {
  try {
    const packed = await cacheForCollection(
      userId,
      "collection",
      [store],
      async () => {
        const started = performance.now();
        // Per run of the loader, so a retry or a second rebuild never mixes phases.
        const phases: Phases = {};
        const poolStart = poolSnapshot();
        // `attachBracketFacts` and the pairs read swallow a failed read and record it; nothing here heard it
        // before, so a flags outage cached a list with no tutor, extra-turn or land-denial bits for the day.
        const { value, fellBack } = await watchSoftFailures(() => loadBrowseCards(userId, undefined, store, phases));
        const { cards, pricesFailed, comboPairs } = value;
        // Logged here, before the not-stored throw: a degraded rebuild is the one worth reading. The data cache never
        // calls the loader on a hit, so a visit served from it logs nothing.
        logRebuild(Math.round(performance.now() - started), source, phases, poolStart);
        if (pricesFailed || fellBack) throw new NotStored(cards, comboPairs, pricesFailed);
        // PACKED: the data cache refuses an entry over 2 MB, which the plain list passes at about
        // 5,400 cards (a 7,256-card reader rebuilt it on every visit). As columns under brotli
        // (`packCollection`) a 23,960-card list is 1.8 MB. The own-both pairs ride beside
        // it, packed too: about 170 rows at 3,170 cards, and 0.23 MB for a reader who owned all 5,031 two-card combos.
        return { packed: packCollection(cards), pairs: packJson(comboPairs) };
      },
      env,
    );
    return await marked({ cards: unpackCollection(packed.packed), pricesFailed: false, comboPairs: unpackJson<OwnBothPairs>(packed.pairs) });
  } catch (error) {
    if (!(error instanceof NotStored)) throw error;
    return await marked({ cards: error.cards, pricesFailed: error.pricesFailed, comboPairs: error.comboPairs });
  }

  /** The list with its combo marks drawn from the decks as they are now. A warm has no reader, so it reads no deck. */
  async function marked(list: { cards: BrowseListCard[]; pricesFailed: boolean; comboPairs: OwnBothPairs }): Promise<CollectionList> {
    if (source === "visit") await markComboPartners(userId, list.cards, list.comboPairs.rows);
    return { cards: list.cards, pricesFailed: list.pricesFailed, comboPairCount: list.comboPairs.pairCount };
  }
}

/**
 * Fills `userId`'s `/collection` list entry, for a collection write to run in `after()`. Every
 * collection write retires the entry (it moves the `collection_stamp` in its key), and the first read after an upload is
 * the "View your collection" press on the summary: with nothing warm it pays the whole rebuild
 * (`loadBrowseCards`) inside the navigation, behind a spinner, while the commander warm started by
 * the same write competes for the same database.
 *
 * An optimisation, never a correctness requirement: a failure or a cut-short run leaves the entry
 * empty and the first visit rebuilds it, as before.
 */
export async function warmCollectionList(userId: string, store: Store, env: NodeJS.ProcessEnv): Promise<void> {
  try {
    await loadCollectionList(userId, store, "warm", env);
  } catch {
    // Swallow: the visit's own read is the correctness backstop.
  }
}
