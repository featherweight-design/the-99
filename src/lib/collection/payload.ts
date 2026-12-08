// `/collection`'s cached list, read by the page. `/api/collection-fields` no longer reads it: it
// reads only the ids a batch names (`loadBrowseCardsFor`), because a miss here rebuilds the whole
// collection and the client asks ~50 times a visit.
//
// The heaviest read on the page by an order of magnitude, which is why it is the one cached across
// visits. The key is history: since the deployment joined every `cacheForUser` key
// (`cache/deployment.ts`), a deploy retires the previous build's entry on its own; see the record
// kept beside the page's read of it.
//
// PRICES RIDE THIS ENTRY, and a price refresh retires it: `seed-prices` stamps
// `catalog_refreshes` after its commit (`stampCatalogRefresh`), and `cacheForUser` puts that
// catalog generation in every key, so the next read after a refresh is a miss. A list whose price
// read FAILED is served and never stored: the loader throws it past `unstable_cache`, which stores
// nothing for a throw, and it is caught here, so the next visit asks again rather than reading
// `Prices didn't load` until the catalog moves.
import { watchSoftFailures } from "../cache/soft-failure";
import { cacheForUser } from "../cache/user-lists";
import { type BrowseListCard } from "./browse";
import { loadBrowseCards } from "./browse-read";
import type { Store } from "../stores/rows";
import { logRebuild, poolSnapshot, type Phases, type RebuildSource } from "./rebuild-timing";
import { packCollection, unpackCollection } from "./packed-list";

/**
 * A list built on a read that FELL BACK, carried out unstored: the prices read failed, or a quiet read (the bracket
 * facts behind the quick chips' bits, the combo partners behind the pair count) recorded a soft failure. The data
 * cache stores nothing for a throw, so the next visit rebuilds instead of serving the gap for a day.
 */
class NotStored extends Error {
  constructor(
    readonly cards: BrowseListCard[],
    readonly comboPairCount: number,
    readonly pricesFailed: boolean,
  ) {
    super("collection list not stored");
  }
}

/**
 * `comboPairCount` is the Two-card combos chip's figure: the collection's distinct own-both pairs. It is not per
 * card, so it rides this entry beside the cards (the fields route cannot carry it), and it retires with the entry:
 * every write that moves a partner (an upload, an edit, a deck write) already drops the tag.
 */
export type CollectionList = { cards: BrowseListCard[]; pricesFailed: boolean; comboPairCount: number };

// A DAY, NOT THE HOUR. The list reads `collection_items`, `card_art_preferences`, `card_bracket_flags`
// and the Spellbook partners. The key names the user, the catalog generation and the deployment; the
// tag drops on the request-path writes to those tables (`invalidateCollectionReaders`: upload confirm,
// edit, history, mark-bought, deck-owned import, precon start; `invalidateArtCaches`: a printing pick;
// `revalidateClaims`: the deck writes that move a claim). So the ceiling backstops a missed tag call
// and a write made outside a request (a seed or probe script, `pull:staging`), which drops nothing.
// At an hour, a reader who came back after lunch found the entry gone and paid the whole rebuild
// (about 1.3 s at 3,000 cards); the audience is a handful of readers, so that was most visits.
const LIST_CEILING_SECONDS = 24 * 60 * 60;

/**
 * `store` is the reader's store (store preference): the list's figures and its Price sort are read from it alone, and
 * it joins the key so a store switch never serves the other store's entry. Mana Pool keeps the key it had, so the
 * switch off rebuilds nothing.
 */
export async function loadCollectionList(
  userId: string,
  store: Store = "manapool",
  /** Who asked: a write's `after()` warm or a reader's visit. Only the rebuild's log line reads it. */
  source: RebuildSource = "visit",
): Promise<CollectionList> {
  try {
    const packed = await cacheForUser(
      userId,
      store === "manapool" ? ["browse-8"] : ["browse-8", store],
      async () => {
        const started = performance.now();
        // Per run of the loader, so a retry or a second rebuild never mixes phases.
        const phases: Phases = {};
        const poolStart = poolSnapshot();
        // `attachBracketFacts` and `attachComboPartners` swallow a failed read and record it; nothing here heard it
        // before, so a flags outage cached a list with no tutor, extra-turn or land-denial bits for the day.
        const { value, fellBack } = await watchSoftFailures(() => loadBrowseCards(userId, undefined, store, phases));
        const { cards, pricesFailed, comboPairCount } = value;
        // Logged here, before the not-stored throw: a degraded rebuild is the one worth reading. The data cache never
        // calls the loader on a hit, so a visit served from it logs nothing.
        logRebuild(Math.round(performance.now() - started), source, phases, poolStart);
        if (pricesFailed || fellBack) throw new NotStored(cards, comboPairCount, pricesFailed);
        // PACKED: the data cache refuses an entry over 2 MB, which the plain list passes at about
        // 5,400 cards (a 7,256-card reader rebuilt it on every visit). As columns under brotli
        // (`packCollection`) a 23,960-card list is 1.8 MB. The key moved to `browse-6` with that shape, and to
        // `browse-7` when the entry gained the combo pair count beside the packed cards, and to `browse-8` when it gained the
        // reader's tokens (`kind: "token"` rows, one more sparse column): an older entry holds none.
        return { packed: packCollection(cards), comboPairCount };
      },
      { ceilingSeconds: LIST_CEILING_SECONDS },
    );
    return { cards: unpackCollection(packed.packed), pricesFailed: false, comboPairCount: packed.comboPairCount };
  } catch (error) {
    if (!(error instanceof NotStored)) throw error;
    return { cards: error.cards, pricesFailed: error.pricesFailed, comboPairCount: error.comboPairCount };
  }
}

/**
 * Fills `userId`'s `/collection` list entry, for a collection write to run in `after()`. Every
 * collection write drops the entry (`revalidateUserLists`), and the first read after an upload is
 * the "View your collection" press on the summary: with nothing warm it pays the whole rebuild
 * (`loadBrowseCards`) inside the navigation, behind a spinner, while the commander warm started by
 * the same write competes for the same database.
 *
 * An optimisation, never a correctness requirement: a failure or a cut-short run leaves the entry
 * empty and the first visit rebuilds it, as before.
 */
export async function warmCollectionList(userId: string, store: Store): Promise<void> {
  try {
    await loadCollectionList(userId, store, "warm");
  } catch {
    // Swallow: the visit's own read is the correctness backstop.
  }
}
