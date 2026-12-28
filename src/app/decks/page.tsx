// /decks — the deck list. This authenticates and loads; `DecksView` owns the
// filters, the order and the URL that carries both.
import { perfRoute } from "../../lib/perf/timing";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUserId } from "../../lib/auth";
import { readPreconSummary } from "../../lib/precons/summary";
import { listDecksWithStats } from "../../lib/decks/read";
import { guidedTileLive } from "../../lib/guided/tile";
import { guidedTried } from "../../lib/guided/tried";
import { listFolders } from "../../lib/decks/folders";
import { loadShoppingRollup } from "../../lib/decks/shopping-rollup";
import { selectParamSuffix } from "../../lib/decks/selection-param";
import { DEFAULT_DECK_SORT, deckSortFromParams } from "../../lib/decks/sort";
import { DECKS_SORT_COOKIE } from "../../components/ui/view-cookie";
import { getCollectionStats } from "../../lib/home/summary";
import { cachePageForUser } from "../../lib/cache/page-cache";
import { getRankedList } from "../../lib/recs/ranked-list";
import { buildableCount } from "../../lib/recs/buildable";
import { DecksView } from "../../components/decks/decks-view";
import { ZoneProvider } from "../../components/zone-context";
import { resolveZone } from "../../lib/zone/server";
import { readLineupCached } from "../../lib/lineup/cached";
import { readerStoreForPage } from "../../lib/stores/preference";
import { StoreProvider } from "../../components/stores/store-provider";
import { requestFlags } from "../../lib/flags/request";
import { publicDeckLinksEnabled } from "../../lib/decks/public-link-flag";
import { pageLanding } from "../../lib/discovery/page-landing";
import { TOOL_PARAM } from "../../lib/discovery/tool-param";
import { RefreshOnReturn } from "../../components/shell/refresh-on-return";
import { ToolLandingMount } from "../../components/discovery/tool-landing-mount";
import { loadFriendDeckPrefs } from "../../lib/social/deck-visibility";
import { readWishlistSync } from "../../lib/wishlist/sync-pref";
import { loadGameHistory } from "../../lib/games/history";
import { gamesFilterFromParams } from "../../lib/games/history-filter";
import { toGamesPayload, type GamesPayload } from "../../lib/games/history-wire";
import { reportSurvived } from "../../lib/sentry/survived";


export default async function DecksPage({
  searchParams,
}: {
  searchParams: Promise<{ commander?: string; select?: string | string[]; strategy?: string | string[]; view?: string | string[]; tool?: string | string[]; deck?: string | string[]; result?: string | string[]; friend?: string | string[]; against?: string | string[] }>;
}) {
  // Ahead of auth, as it has always been: the redirect is a URL rewrite and
  // needs no user.
  const params = await searchParams;
  if (params.commander) {
    // The synergy picks ride along. `selectParamSuffix` is empty when nothing
    // uuid-shaped survives, so a build with no selection lands on exactly the
    // URL this page has always produced.
    redirect(
      `/decks/new?commander=${encodeURIComponent(params.commander)}` +
        selectParamSuffix(params.select) +
        // The strategy the commander page's "Build with this" carried; New deck checks it against the commander.
        (typeof params.strategy === "string" && params.strategy !== "" ? `&strategy=${encodeURIComponent(params.strategy)}` : ""),
    );
  }

  const userId = await requireUserId();
  // The order this browser stored, a hint only (anything that is not an order reads as absent). Outside the cached payload:
  // the server draws the same decks in the reader's order.
  const storedSort = deckSortFromParams((await cookies()).get(DECKS_SORT_COOKIE)?.value);
  // The reader's resolved switches, once for the whole render: every switch below, the cached
  // payload's key and its load all decide from this one env.
  const env = await requestFlags(userId);
  // Stats on /decks: the page draws Stats for `?view=stats` alone and reads the Stats payload only then. A bare /decks is always Tiles: the
  // view is no longer remembered (Hugh, 2026-10-13), so a returning reader is never opened on Stats. It is
  // its own cache entry, so Tiles pays nothing for it.
  const askedView = Array.isArray(params.view) ? params.view[0] : params.view;
  const asked: "tiles" | "stats" | "games" = askedView === "stats" || askedView === "games" ? askedView : "tiles";
  // The Stats view's flag below; Games has its own read (after the cached payload) and draws as Decks until it lands.
  const view = asked === "stats" ? "stats" : "tiles";
  // Try it's landing for Stats for your decks (discovery R2·3): `?tool=lineup` haloes the Tiles · Stats switch;
  // anything else is stripped.
  const { landing, request } = pageLanding(params[TOOL_PARAM], env, "lineup");
  // The reader's store (store choice): it prices the tiles' To buy figures and the Stats values, and keys both cached
  // entries, so a store change never serves another store's figures. An unreadable preference prices in Mana Pool.
  const store = await readerStoreForPage(userId);
  const lineupData = view === "stats"
    ? readLineupCached(userId, env, store)
    : null;
  // `measure:load`'s spans (PERF_TIMING=1 only; a pass-through otherwise).
  const perf = perfRoute("/decks");
  // The whole payload is cached for this reader, keyed on their data stamp: see page-cache.ts
  // for why that is correct after any write, from anywhere.
  // The precons line's meta is catalog data, the same for every reader, so it is read beside the
  // cached payload rather than inside it; a failed read keeps the line and drops the meta.
  const preconSummary = readPreconSummary();
  const data = await cachePageForUser(userId, "decks", [store], async (env) => {
    const [decks, shopping, folders, wishlistOn, triedGuided] = await Promise.all([
      // The sort has no default in the reader, so no caller's order can move
      // under it. The server hands back this order and the client re-sorts from
      // there without a request.
      // This is the one caller that draws the in-use-elsewhere clause, so it is
      // the one that pays for the availability read behind it.
      perf.timed("listDecks", () => listDecksWithStats(userId, DEFAULT_DECK_SORT, {
        includeInUseElsewhere: true,
        // This is the surface that draws `N proxies` and the covered status pill.
        includeProxyStats: true,
        // And the deck-state marks: the hollow plate for a deck with no version,
        // the pending edge for one whose draft has moved, and the change figure
        // in the detail row.
        includeDeckState: true,
        // The tile's wash IS the commander's art, so this surface pays for the
        // copy the player owns rather than drawing another printing's.
        includeCommanderArt: true,
        // The tile's bracket chip reads each deck's last analyzed bracket, which the Analysis tab explains.
        includeBracket: true,
        // And the tile's notice: a notice qualifies an analysis the tab draws.
        includeNotice: true,
      })),
      // The tile's To buy figure reads its copies and its cost from the same
      // roll-up, so the count and the price always cover the same cards.
      perf.timed("shoppingRollup", () => loadShoppingRollup(userId, undefined, store)),
      // The shelf line's own read, and it cannot be derived from the decks above:
      // a folder holding no decks has no deck row to be named by, and landing on
      // that empty shelf is the whole loop the create flow teaches.
      perf.timed("folders", () => listFolders(userId)),
      // Keep off my wishlist (cart on your wishlist, M1): the ⋯ row draws only while Settings' switch is on. In the
      // payload: `user_prefs` carries the data stamp trigger, so turning it on or off moves this page's key.
      perf.timed("wishlistSync", () => readWishlistSync(userId)),
      // New deck's Guided build moment (M18): `guided_builds` carries the stamp trigger too, so a first run moves the key.
      perf.timed("guidedTried", () => guidedTried(userId)),
    ]);

    // Only the zero state prints these two, and `getRankedList` recomputes the
    // whole score set on a cache miss — real work to do on a page that throws the
    // answer away as soon as the player owns one deck.
    const [ranked, stats] =
      decks.length === 0
        ? await Promise.all([
            perf.timed("rankedList", () => getRankedList(userId, env)),
            perf.timed("collectionStats", () => getCollectionStats(userId)),
          ])
        : [null, null];

    return {
      value: {
        decks, folders, shopping, wishlistOn, triedGuided,
        // The true count, from the one definition (Hugh, 2026-09-28): the old cap of nine
        // understated every real collection. 0 draws no line.
        buildable: buildableCount(ranked) ?? 0,
        // Copies owned, not distinct names: `1,284 cards` is what a player has.
        cards: stats?.totalCards ?? 0,
      },
      // A degraded ranking recomputes on every visit by design; a stored one would freeze it.
      store: !ranked?.degraded,
    };
  }, env);
  // A guided run's line lasts a day, and a saved list can be older than that: its age is judged again on every request.
  const now = new Date();
  const decks = data.decks.map((d) => (d.guided && !guidedTileLive(d.guided, now.getTime()) ? { ...d, guided: null } : d));
  // Hidden from friends (friend decks README 4): the reader's own two Settings rules, which decide whether a tile's ⋯
  // row draws locked. Read per request, AFTER the cached payload and outside it (`PER_REQUEST_READS`): the module is
  // the one cross-user reads share, and a payload reaching it would be keyed on every friend's stamp for no reason.
  // A failed read costs the tiles that row, nothing else, as on the deck page.
  const friendPrefs = await loadFriendDeckPrefs(userId).catch((error) => {
    // not a fallback: read after the cached load, never stored.
    reportSurvived("decks.friend-prefs", error);
    return null;
  });
  // The cross-deck Games view (game history, PR 2+3): the first window and its aggregates, read for `?view=games` alone, so
  // Decks and Stats pay nothing. Per request and after the cached payload (`PER_REQUEST_READS`): it is the viewer's own games,
  // keyed on no stamp the payload has. A read that throws draws the tiles and the toast, never an empty history that lies.
  let games: GamesPayload | null = null;
  let gamesFailed = false;
  // The filters ride the address (`deck`, `result`, `friend`, `against`), so a reload or a shared link lands on the same list.
  const gamesFilter = gamesFilterFromParams((key) => params[key as keyof typeof params]);
  if (asked === "games") {
    try {
      games = toGamesPayload(await loadGameHistory(userId, { store, filter: gamesFilter, zone: await resolveZone() }), gamesFilter);
      // A read with no aggregates cannot draw the view: it is a failed read like a throw, never a silent Decks.
      if (games === null) gamesFailed = true;
    } catch (error) {
      reportSurvived("decks.games", error);
      // not a fallback: read after the cached load and never stored; the view says the read failed rather than drawing an empty history.
      gamesFailed = true;
    }
  }

  return (
    <>
    <ToolLandingMount landing={landing} request={request} />
    {/* The decks alone. A redraw hands Games back its first window only, under a reader part way down the rest, and one
        asked for on Stats can land after the reader has flipped back to Decks and pull them to Stats again. */}
    <RefreshOnReturn deploymentId={process.env.VERCEL_DEPLOYMENT_ID ?? null} plainOnly />
    <ZoneProvider zone={await resolveZone()}>
      <StoreProvider store={store}>
      <DecksView
        decks={decks}
        folders={data.folders}
        shopping={data.shopping}
        precons={preconSummary ? { summary: await preconSummary } : null}
        friendPrefs={friendPrefs}
        publicLinks={publicDeckLinksEnabled(env)}
        // A payload stored before the field existed has none: no row until the stamp moves.
        wishlistOn={data.wishlistOn === true}
        // Strictly false: a payload stored before the field existed says nothing, so no moment until the stamp moves.
        guidedMoment={decks.length > 0 && data.triedGuided === false}
        buildable={data.buildable}
        cards={data.cards}
        storedSort={storedSort}
        // One clock for the whole page, read on the server. Every relative date
        // below agrees because they are all measured against this instant.
        now={now.toISOString()}
        lineup={{
          data: lineupData ? await lineupData : null,
          view,
        }}
        games={{ data: games, failed: gamesFailed }}
      />
      </StoreProvider>
    </ZoneProvider>
    </>
  );
}
