// /collection/proxies — what you're printing.
//
// Reached by its tab in the collection's place head, and never a nav pillar of its own:
// it is a corner of the collection rather than a peer of it. Read-only by
// ruling, because a row belongs to several decks and the sheet's control is per
// deck — unmarking happens where the decision was made, via the deck links.

import { cookies } from "next/headers";

import { requireUserId } from "../../../../lib/auth";
import { parseProxyViewCookie, PROXY_VIEW_COOKIE } from "../../../../components/ui/view-cookie";
import { requestFlags } from "../../../../lib/flags/request";
import { readerStoreForPage } from "../../../../lib/stores/preference";
import { StoreProvider } from "../../../../components/stores/store-provider";
import { STORE_INFO } from "../../../../lib/stores/info";
import { loadProxyList } from "../../../../lib/decks/proxy-list";
import { userHasDecks } from "../../../../lib/decks/proxy-list";
import { ProxyListView } from "../../../../components/decks/proxy-list-view";
import { getCollectionStats } from "../../../../lib/home/summary";

export default async function ProxiesPage() {
  const userId = await requireUserId();
  // The view this browser stored, a hint only (anything but `list` or `card` reads as absent).
  const storedView = parseProxyViewCookie((await cookies()).get(PROXY_VIEW_COOKIE)?.value);
  // The deck count decides WHICH empty state renders, and the collection figure
  // decides whether the subtitle carries its second clause — a reader with no
  // collection needs no reassurance about one they never made.
  // `userHasDecks`, not `listDecksWithStats`: that loader runs an aggregate and,
  // for a flippable deck, the user-wide claim and seniority query behind
  // `loadDeckBuyRows` — all of it discarded here for one boolean.
  const [list, hasDecks, stats] = await Promise.all([
    // The reader's store's figures (store preference); Mana Pool while the switch is off for them or the read fails.
    requestFlags(userId).then((env) => readerStoreForPage(userId, env)).then((store) => loadProxyList(userId, store).then((list) => ({ ...list, store }))),
    userHasDecks(userId),
    getCollectionStats(userId),
  ]);

  // The group's place head (`(list)/layout.tsx`) sits above the list's padded column so its
  // strip lands where /collection's does (E19).
  return (
    <StoreProvider store={list.store}>
    <div className="flex flex-col">
      <ProxyListView
        rows={list.rows}
        newestAsOf={list.newestAsOf}
        hasDecks={hasDecks}
        hasCollection={stats.totalCards > 0}
        store={STORE_INFO[list.store]}
        storedView={storedView}
      />
    </div>
    </StoreProvider>
  );
}
