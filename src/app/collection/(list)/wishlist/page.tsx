// /collection/wishlist — cards wanted outside any deck (Social R2 PR 4, boards W1–W5 and WP1–WP5).
//
// The fifth tab of the place strip, always drawn (its switch, `SOCIAL_WISHLIST_ENABLED`, is retired). The page reads the reader's own lines as tiles, the one-time collected strip's notices
// and whether the reader has a friend (the meta line's `Your friends can see this list`); with the wishlist sync on, the
// reader's deck names for the split by deck, and otherwise the one-time offer's count. The view owns the search and
// every write.

import { requireUserId } from "../../../../lib/auth";
import { requestFlags } from "../../../../lib/flags/request";
import { wishlistTileLine } from "../../../../lib/wishlist/tile-line";
import { loadWishlistTiles } from "../../../../lib/wishlist/wishlist";
import { loadCollectedNotices } from "../../../../lib/wishlist/collected";
import { listFriends } from "../../../../lib/social/access";
import { WishlistPreconAlerts } from "../../../../components/decks/precons/precon-alert";
import { StoreProvider } from "../../../../components/stores/store-provider";
import { loadPreconAlerts } from "../../../../lib/precons/price-alerts-read";
import { preconPricesEnabled } from "../../../../lib/precons/price-flag";
import { pricePushOn } from "../../../../lib/precons/price-read";
import { captureServerError } from "../../../../lib/sentry/capture";
import { WishlistView } from "../../../../components/wishlist/wishlist-view";
import { pageLanding } from "../../../../lib/discovery/page-landing";
import { readerStoreForPage } from "../../../../lib/stores/preference";
import { TOOL_PARAM } from "../../../../lib/discovery/tool-param";
import { ToolLandingMount } from "../../../../components/discovery/tool-landing-mount";
import { loadWishlistTabExtras } from "../../../../lib/wishlist/offer";

export default async function CollectionWishlistPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // The reader first: the landing is decided from their switches (`requestFlags`).
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  // Try it's landing (discovery R2·3): `?tool=wishlist` haloes the search; anything else is stripped.
  const { landing, request } = pageLanding((await searchParams)[TOOL_PARAM], env, "wishlist");
  const storeRead = readerStoreForPage(userId);
  const [{ tiles, newestAsOf }, notices, hasFriend, { decks, offer }, alerts] = await Promise.all([
    // The reader's store's figures (store preference); Mana Pool when they chose none or the read fails.
    storeRead.then((store) => loadWishlistTiles(userId, store)),
    loadCollectedNotices(userId),
    // A friends read that fails draws the meta line without `Your friends can see this list`, never a broken page. The
    // page is read per request (not a `cachePageForUser` page), so nothing stale can be kept.
    listFriends(userId).then((f) => f.length > 0, (error: unknown) => {
      console.warn("[wishlist] friends unreadable; drawing the list without the friends line", error instanceof Error ? error.message : "");
      return false;
    }),
    // Cart on your wishlist: the deck names the split needs while the sync is on (call 3), or the one-time offer's
    // count while it is off (call 2). A failed read is reported there and draws the one grid with no offer.
    loadWishlistTabExtras(userId),
    // Precon price alerts, in their own box above the cards. A failed read is reported and draws the tab without it.
    preconPricesEnabled(env)
      ? storeRead.then((store) => Promise.all([loadPreconAlerts(userId, store), pricePushOn(userId), store])).catch((error) => {
        console.error("[wishlist] precon alerts unreadable", error);
        captureServerError("wishlist.precon-alerts", error);
        return null;
      })
      : null,
  ]);
  return (
    <>
    <ToolLandingMount landing={landing} request={request} />
    <WishlistView
      tiles={tiles.map((t) => ({
        oracleId: t.oracleId,
        name: t.name,
        imageUri: t.imageUri,
        want: t.quantity,
        have: t.owned,
        addedAt: t.addedAt.toISOString(),
        line: wishlistTileLine(t, newestAsOf),
        price: t.price ? { cents: t.price.cents, foilCents: t.price.foilCents, etchedCents: t.price.etchedCents, asOf: t.price.asOf.toISOString(), ...(t.price.soldOut && { soldOut: true as const }) } : null,
        source: t.source,
        deckIds: t.deckIds,
        ...(t.notLegal ? { notLegal: true as const } : {}),
      }))}
      notices={notices.map((n) => ({ oracleId: n.oracleId, name: n.name, collectedAt: n.collectedAt.toISOString() }))}
      hasFriend={hasFriend}
      newestAsOf={newestAsOf ? newestAsOf.toISOString() : null}
      decks={decks}
      offer={offer}
      precons={alerts && alerts[0].length > 0 ? <StoreProvider store={alerts[2]}><WishlistPreconAlerts rows={alerts[0]} pushOn={alerts[1]} /></StoreProvider> : undefined}
    />
    </>
  );
}
