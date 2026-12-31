// /decks/[id] — Builder page.
// §Builder Spine, §Role Counter Strip, §Guided Banner, §Degraded Suggestions Banner.
import { Suspense } from "react";
import { openFactsOf } from "../../../lib/decks/open-entry";
import { readDeckOpenFacts } from "../../../lib/decks/open-facts-read";
import { DeckOpenLoading } from "../../../components/decks/deck-open-loading";
import { ZoneProvider } from "../../../components/zone-context";
import { resolveZone } from "../../../lib/zone/server";
import { perfRoute } from "../../../lib/perf/timing";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { preload } from "react-dom";
import { loadCandidateFacts } from "../../../lib/profile/candidate-facts";
import { loadCompletionPartners } from "../../../lib/combos/near-miss";
import { comboFor, comboLookupIds, deckComboMarks } from "../../../lib/combos/attach";
import { assembleDeckCards, assembleTopOffCandidates, priceRow } from "../../../lib/decks/assemble-cards";
import { dropDismissed, readDismissedSuggestions } from "../../../lib/precons/suggestion-dismissed";
import { readPreconAddReceipt } from "../../../lib/precons/add-receipt-read";
import { readImportAddReceipt } from "../../../lib/decks/import-add-receipt";
import { readPreconArrival } from "../../../lib/precons/arrival-read";
import { carryOnArrival } from "../../../lib/precons/arrival-carry";
import { readDeckPreconLink } from "../../../lib/precons/link-read";
import { readDeckOriginAndStart } from "../../../lib/precons/start-version";
import { readDeckUpgrade } from "../../../lib/precons/upgrade/deck-read";
import { howDeckWinsEnabled } from "../../../lib/how-deck-wins/flag";
import { readGuidedStart } from "../../../lib/how-deck-wins/store";
import { loadDeckStrategy } from "../../../lib/strategy/load";
import { readTuningIntroSeen } from "../../../lib/tuning/intro-seen";
import { readPageTours } from "../../../lib/discovery/page-tours";
import { DeckTour } from "../../../components/decks/deck-tour";
import { requireUserId } from "../../../lib/auth";
import { getDeckDetail, listDecksWithStats } from "../../../lib/decks/read";
import { addPartnerOffer } from "../../../lib/decks/partner";
import { listFolders } from "../../../lib/decks/folders";
import { loadCommanderPrintings } from "../../../lib/sets/printed-in-read";
import { cacheForUser } from "../../../lib/cache/user-lists";
import { recordSoftFailure } from "../../../lib/cache/soft-failure";
import { readDeckSynergy } from "../../../lib/decks/deck-synergy";
import { chainArt } from "../../../lib/cards/chain-art";
import { indexGeneration } from "../../../lib/cache/index-generation";
import { loadInDeckPartnersCached } from "../../../lib/combos/in-deck-cache";
import { loadNearCombos } from "../../../lib/combos/near-combos";
import { loadDeckSuggestions } from "../../../lib/decks/suggestions-read";
import { applyConsiderLabels, considerLabelDeps, considerLabels } from "../../../lib/decks/consider-labels";
import { DeckStage, type DeckRest } from "../../../components/decks/deck-stage";
import { isServerActionRequest } from "../../../lib/wishlist/sync-trigger";
import { readStoredPermits } from "../../../lib/profile/stored";
import { randomUUID } from "node:crypto";
import { LandingKeyed } from "../../../components/decks/landing-keyed";
import {
  ARCHIDEKT_PARAM,
  arrivedFromImport,
  readArrivedFromLink,
  IMPORTED_PARAM,
  PRECON_ADDED_PARAM,
  PRECON_ARRIVAL_PARAM,
  arrivedFromPrecon,
  PRINTINGS_PARAM,
  readArrivalPrintings,
  readUpdateArrival,
  UPDATED_PARAM,
} from "../../../lib/decks/arrival";
import {
  listLastSlotsCandidates,
  poolEmptiedByNegativeCut,
  type TopOffCandidateWithFacts,
} from "../../../lib/decks/last-slots";
import { loadPrices } from "../../../lib/decks/price-query";
import { readHeldPricePicks } from "../../../lib/decks/printings";
import { loadAvailability } from "../../../lib/decks/availability-query";
import { provenanceForm } from "../../../lib/decks/price";
import { listDeckGames, summarizeGames } from "../../../lib/decks/games";
import { readFillPasses } from "../../../lib/decks/fill-passes";
import { deckBodySize } from "../../../lib/decks/deck-size";
import { hasChanges, loadDraftState, loadVersionShape } from "../../../lib/decks/draft-state";
import { listVersions } from "../../../lib/decks/versions";
import { roleCounterFor } from "../../../lib/decks/label-role-counts";
import { readDeckNotes } from "../../../lib/decks/notes-read";
import { loadJobRows } from "../../../lib/decks/job-rows";
import { loadDeckMix } from "../../../lib/decks/deck-mix";
import { settleLabelRead } from "../../../lib/decks/label-read-settle";
import { loadStatsLabels } from "../../../lib/decks/stats-labels";
import { loadStatsAverage } from "../../../lib/decks/stats-average-load";
import { loadLandMana } from "../../../lib/decks/land-mana";
import { loadSourceMana } from "../../../lib/decks/source-mana";
import { loadDeckOpponents, opponentsWire } from "../../../lib/decks/deck-opponents-read";
import { loadFriendDeckPrefs } from "../../../lib/social/deck-visibility";
import { readWishlistSync } from "../../../lib/wishlist/sync-pref";
import { captureServerError } from "../../../lib/sentry/capture";
import { tablePrefill } from "../../../lib/social/rule-zero-log";
import { logPrefillGame, logPrefillTable } from "../../../lib/rule-zero/table-view";
import { gameLandingId, quickLogPrefill } from "../../../lib/games/landing";
import { loadDeckNotices } from "../../../lib/notices/read";
import { NOTICES_PARAM, readNoticesArrival } from "../../../lib/notices/arrival";
import { SwapToolsProvider } from "../../../lib/swaps/context";
import { printedNameOf } from "../../../lib/collection/browse";
import { loadDeckTokens } from "../../../lib/tokens/read";
import { DeckMaybeProvider } from "../../../components/decks/deck-maybe-context";
import { DeckCardTagsProvider } from "../../../components/decks/deck-card-tags-context";
import { loadDeckCardTags } from "../../../lib/decks/card-tags";
import { DeckTokensProvider } from "../../../components/decks/deck-tokens-context";
import { loadMaybeCards } from "../../../lib/decks/maybe-read";
import { maybeExtras, readTopOffCardRows, topOffRoles } from "../../../lib/decks/top-off-cards";
import { GotItProvider } from "../../../components/decks/got-it";
import { ChangeCommanderProvider } from "../../../components/decks/change-commander-context";
import { readShoppingLimit } from "../../../lib/swaps/read";
import { BODY_PARAM, initialBuilderView, readBuilderView, readDeckBody, readHubTool, TAB_PARAM } from "../../../lib/decks/builder-view";
import { isUuid } from "../../../lib/uuid";
import { requestFlags } from "../../../lib/flags/request";
import { hasDeckStrategies } from "../../../lib/commander-strategies/deck";
import { strategyIdeasEnabled } from "../../../lib/commander-strategies/flag";
import { publicDeckLinksEnabled } from "../../../lib/decks/public-link-flag";
import { readerStoreForPage } from "../../../lib/stores/preference";
import { StoreProvider } from "../../../components/stores/store-provider";
import { preconUpgradeEnabled } from "../../../lib/precons/upgrade/flag";
import { GuidedRunLine } from "../../../components/decks/guided/guided-run-line";
import { GuidedGate } from "../../../components/decks/guided/guided-gate";
import { guidedV2Enabled } from "../../../lib/guided/v2/flag";
import { markGuidedSeenAction, readGuidedStateAction } from "../../decks/guided-actions";
import { GUIDED_REFUSED_PARAM, GUIDED_REFUSED_VALUE } from "../../../lib/guided/sheet";
import { SWITCH_FLAGS } from "../../../lib/flags/flags";
import { TOOL_PARAM, deckToolLanding } from "../../../lib/discovery/tools";
import { loadRecentSet } from "../../../lib/decks/new-in";
import { reportSurvived } from "../../../lib/sentry/survived";

// The two reads below are the builder's expensive half — measured against the
// largest deck in the database, `loadDeckSuggestions` took 543ms and
// `readSynergyCards` 185ms of the ~900ms the page spent on data, and it paid both
// again every time the reader came back from the Changes or Versions tab. Neither
// depends on anything but the reader's own rows, so both are cached under the same
// `user-lists:<userId>` tag every deck write already drops (`revalidateClaims`
// calls `revalidateUserLists`). No new tag, and no new invalidation site: the
// deck writes that revalidate paths without dropping the tag only ever touch
// `deck_cards.auto`, the game log, or nothing at all, none of which either payload
// reads.
//
// The leading element of each key is a version, bumped when a deployment changed
// what the payload says for unchanged rows. Since the deployment joined every
// `cacheForUser` key (`cache/deployment.ts`) a deploy retires old entries on its own, so
// these versions are history rather than a rule, and no new bump is owed.
// Bumped to "2" when `mix` joined the payload: an entry cached under "1" holds no mix, and
// a reader destructuring one would hand the strip `undefined` and throw on its first cell.
// A payload's key travels with its SHAPE, not only with its inputs.
//
// AND WITH ITS SOURCES. The payload now carries the mix, so it depends on the commander
// index — which `cacheForUser`'s catalog generation does not observe. `/decks/[id]/changes`
// keys on the index generation, and a key that did it on one route and not the other would
// be worse than both being stale: the same deck would report different targets on two
// surfaces whose whole contract is that they are the same five cells.
//
// "3": role-targets PR 3. The shelves count an unlabeled card in its single front-face role, so a
// warm "2" entry holds suggestions picked under the every-role count.
const SUGGESTIONS_KEY = ["deck-suggestions", "3"];
// The ranked support list's key and cache live with its reader, `readDeckSynergy`, which the bulk
// controls' allow-list reads too.

// Suggested changes and Proposed cuts run as Server Actions invoked from this page, so the page's limit bounds them, and
// their `after()` work too: Next runs `after` for the route's configured limit. 600s is Suggested changes v2's (plan
// 2026-10-27, P2): a run of up to four streamed calls inside `V2_RUN_BUDGET_MS`, several times the prototype's p90 at
// N=20, with the writes in the margin. Proposed cuts' 170s deadline (CUTS_MODEL_TIMEOUT_MS, small items G2) and v10's
// 110s (MODEL_TIMEOUT_MS) fit well under it, and a function bills only while it runs. `src/lib/tuning/limits.test.ts`
// fails if any of them stops fitting under this figure.
export const maxDuration = 600;

type DeckPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * A DIRECT LOAD's header (a typed address, a refresh, a shared link): `loading.tsx` draws the band's art ground alone while this
 * awaits one lean read of the deck's header facts, then the body renders inside its own boundary whose fallback is the header
 * skeleton with the name, tagline and commander line placed once. The body's reads start with the facts read, not after it: the
 * facts promise is created here and only the FALLBACK waits on it, a fallback that suspends handing the screen back to
 * `loading.tsx`. A press still carries its own facts (`open-entry`) and never waits on this. The ownership guard stays in the
 * body: a deck that is not the reader's draws `notFound()` there, and its facts read answers null (the bars stay).
 */
async function DirectLoadFacts({ read }: { read: Promise<Awaited<ReturnType<typeof readDeckOpenFacts>>> }) {
  const lean = await read;
  return <DeckOpenLoading lean={lean ?? undefined} />;
}

export default async function DeckBuilderPage(props: DeckPageProps) {
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const userId = await requireUserId();
  // Fail-soft: a failed facts read leaves the bars, the page itself is unaffected.
  const facts = readDeckOpenFacts(id, userId).catch((error) => {
    reportSurvived("deck.open-facts", error);
    return null;
  });
  return (
    <Suspense fallback={<DirectLoadFacts read={facts} />}>
      <DeckBuilderBody {...props} />
    </Suspense>
  );
}

async function DeckBuilderBody({
  params,
  searchParams,
}: DeckPageProps) {
  const { id } = await params;
  const query = await searchParams;
  // A malformed segment reaching a uuid column is a 500 where the route means
  // not-found, so every deck route answers it here rather than passing it on.
  // This is the note the other deck routes point at; it lived in the retired
  // `versions/page.tsx` until that route was deleted.
  if (!isUuid(id)) notFound();
  const userId = await requireUserId();
  // The reader's switches, resolved ONCE for this render: every switch below decides from this env, and so
  // does every reader it starts, the claim model (`loadAvailability`) included.
  const env = await requestFlags(userId);
  // `measure:load`'s spans (PERF_TIMING=1 only; a pass-through otherwise).
  const perf = perfRoute("/decks/[id]");
  // THE PRECON CARRY-OVER, INLINE ON THE ARRIVAL VISIT (small items 5, d9's ruling): the start's own landing
  // (`?from=precon`) stores the deck's first reading and attaches the precon's Overview before anything
  // reads the stored reading, so the header's bracket shows at once and no pending state is drawn. Started
  // now, beside Stage A, and awaited only by the reads of what it writes (the chip and the notices below).
  // Every other visit runs nothing; a repeat is a no-op (`arrival-carry.ts`), and it never throws.
  const carried = perf.timed("preconCarry", () => carryOnArrival(
    arrivedFromPrecon(query[PRECON_ARRIVAL_PARAM]), id, userId, env,
  ));

  // STAGE A: every read the next wave waits on starts NOW, beside the ownership guard rather than
  // after it. Each is owner-scoped in its own SQL — `getDeckDetail`, the draft's snapshot, the fill
  // passes, the versions, the games and the suggestions' `requireDeck` all refuse a deck the reader
  // does not own — so a stranger's deck id has no data read against it, and the guard below only
  // decides what to RENDER. The page used to take these after the guard, in series: 418ms of `getDeckDetail`
  // before a wave whose longest read was 330ms, on the deck `measure:load` walks.
  //
  // Each early read is marked handled at once, because on a deck the reader does not own the
  // page leaves through `notFound()` before awaiting them, and a rejection nobody listens for is
  // fatal in Node. The marking does not swallow anything: the promise itself still rejects for
  // the `Promise.all` that awaits it.
  const early = <T,>(p: Promise<T>): Promise<T> => { p.catch(() => {}); return p; };
  // THE CARD LIST FIRST (Hugh, 2026-12-21). A plain open, a deck with cards at its bare address, sends the header and the
  // list as soon as their reads land and streams the rest (`DeckRest`) behind them. An open that lands somewhere (any
  // parameter: a tab, a receipt, a Try it) may need the rest on its first frame, and a Server Action's own refresh draws over
  // a page that already holds it, so both wait for everything.
  const h = await headers();
  const plain = Object.keys(query).length === 0
    && !isServerActionRequest({ action: h.get("next-action"), contentType: h.get("content-type") });
  // The rest's reads are the page's slow ones, and the database pool is small: on a plain open they start once the
  // list's own reads have landed (`listReady`), so they never queue in front of them. Otherwise they start at once.
  let listReady: () => void = () => {};
  const listRead = perf.timed("list", () => new Promise<void>((resolve) => { listReady = resolve; }));
  // The reader's store (store choice, design #3200): Mana Pool unless they chose another. The
  // deck's prices and its tokens' are read in it, and every price surface below draws its name. An
  // unreadable preference prices in Mana Pool, the default, rather than failing the page.
  const storeRead = readerStoreForPage(userId);
  // ONE availability read for the page, from this deck's vantage over the whole collection.
  // `getDeckDetail` (its own rows and commanders) and the candidate pool below both used to run
  // the claim model separately, ~150ms each on staging, the second only after the detail had
  // resolved; the model costs the same however few ids it is asked for. Reader-scoped by
  // `userId`, so a stranger's deck id reads nothing but the reader's own collection.
  const availabilityRead = early(
    perf.timed("availability", () => loadAvailability(userId, { excludeDeckId: id })).catch((error) => {
      reportSurvived("deck.availability", error);
      recordSoftFailure();
      return null;
    }),
  );
  const detailRead = early(perf.timed("getDeckDetail", () => getDeckDetail(id, userId, availabilityRead)));
  // The deck's held printing picks, which every price read below takes: read with the detail rather than after it.
  const pricePicksRead = early(perf.timed("pricePicks", () => readHeldPricePicks(userId, [id])));
  // The guided gate's run, on the first paint so that is already the wait (never the deck, then the wait). Beside the cards,
  // not after them: asked for last, it seemed to hold the list about 0.4 s more (staging's spans, 2026-12-22), and a run that ended meanwhile
  // read as done over cards from before it.
  // Only a guided v2 reader can have a drafted run the gate holds the page for; a v1 reader's line reads its own run on the client.
  const guidedGateRead = preconUpgradeEnabled(env) && guidedV2Enabled(env)
    ? early(perf.timed("guidedGate", () => readGuidedStateAction(id)).catch((error) => {
      reportSurvived("deck.guided-gate", error);
      return null;
    }))
    : Promise.resolve(null);
  // "How does this deck win?" (its switch on): what Guided build followed and was told, which the field starts with, and the
  // themes they picked there, which the full Overview's section repeats. A read that fails starts the field empty.
  const asksWinRead = howDeckWinsEnabled(env)
    ? early(perf.timed("guidedWords", () => readGuidedStart(id, userId)).catch((error) => {
      reportSurvived("deck.guided-words", error);
      return { guided: null, themes: [] };
    }))
    : Promise.resolve(undefined);
  // Refine strategy is drawn where this commander has strategies to measure the deck against. A failed read leaves the tool out.
  const refineRead = strategyIdeasEnabled(env)
    ? early(detailRead.then((d) => (d ? perf.timed("strategies", () => hasDeckStrategies([d.commander.oracleId, ...(d.partner ? [d.partner.oracleId] : [])])) : false)).catch((error) => {
      reportSurvived("deck.strategies", error);
      return false;
    }))
    : Promise.resolve(false);
  const restTurn = early(plain ? detailRead.then((d) => (d && d.cards.length > 0 ? listRead : undefined)) : Promise.resolve());
  // The Jobs card's labels start the moment the detail resolves, beside every other read, and are
  // awaited only where the card is drawn.
  // One label read serves the Jobs card and the Mana colors card's non-land sources.
  const statsLabelsRead = early(detailRead.then((d) => (d ? perf.timed("statsLabels", () => loadStatsLabels(d.cards)) : null)));
  const statsJobsRead = early(Promise.all([detailRead, statsLabelsRead]).then(([d, labels]) => (d ? loadJobRows(d.cards, labels) : null)));
  // The Colors card's land supply: what each land in the deck can add, read from the catalog's text
  // the moment the detail resolves, and awaited only where the card is drawn.
  const statsLandsRead = early(detailRead.then((d) => (d
    ? perf.timed("statsLands", () => loadLandMana(d.cards, [...d.commander.colorIdentity, ...(d.partner?.colorIdentity ?? [])]))
    : null)));
  // The same card's non-land sources: which cards make mana comes from the labels, the colors from the text.
  const statsSourcesRead = early(Promise.all([detailRead, statsLabelsRead]).then(([d, labels]) => (d
    ? perf.timed("statsSources", () => loadSourceMana(d.cards, [...d.commander.colorIdentity, ...(d.partner?.colorIdentity ?? [])], labels))
    : null)));
  // The Average card's basis: the commander's (or pair's, or colors') average deck, through the basis chain.
  const statsAverageRead = early(detailRead.then((d) => (d ? perf.timed("statsAverage", () => loadStatsAverage(d)) : null)));
  // A 60-second cached read shared by both cached payloads below, resolved once rather than
  // per entry, and chained into the suggestions rather than awaited on its own.
  const indexGenRead = early(perf.timed("indexGeneration", () => indexGeneration()));
  // THE ROW'S COMBO MARKS start the moment the detail resolves, beside the suggestions read, not after it: the statement needs only
  // the deck's own card and commander ids. It used to start with the candidate-keyed reads below and, at ~390ms, was the last to
  // finish. Cached by its inputs (`in-deck-cache.ts`); a read that fails answers null, as it did inline.
  const inDeckCombosRead = early(
    restTurn.then(() => detailRead).then((d) =>
      d
        ? perf.timed("inDeckCombos", () => loadInDeckPartnersCached({
            userId,
            deckId: id,
            deckOracleIds: d.cards.map((c) => c.oracleId),
            commanderOracleIds: [d.commander.oracleId, ...(d.partner ? [d.partner.oracleId] : [])],
          })).catch((error) => {
            reportSurvived("deck.first-reads", error);
            return null;
          })
        : null,
    ),
  );
  // COMBOS ONE PIECE AWAY (combos close, G7): the status line's segment and its list, two-card combos
  // only (G2). Started with the request beside the row's combo marks; it needs only the deck id. NOT
  // cached: where each missing piece is moves with availability and prices. A read that fails answers null, and the page draws no segment.
  const nearCombosRead = early(
    // Uncapped: the sheet lists every combo its count names, so the segment's count and the sheet's
    // rows always agree. Two-card near combos run to 54 on staging's busiest deck, a small payload.
    restTurn.then(() => perf.timed("nearCombos", async () => loadNearCombos({ userId, deckId: id, maxPieces: 2, cap: Number.POSITIVE_INFINITY, store: await storeRead }))).catch((error) => {
      reportSurvived("deck.near-combos", error);
      return null;
    }),
  );
  // The mix strip's targets for the list's own frame. The rest brings the suggestions payload's mix, resolved through the
  // same `recommendedMix` chain, so the strip and the shelves are one figure once it lands.
  const listMixRead = plain ? early(perf.timed("mix", () => loadDeckMix(id, userId, "labels"))) : null;
  const suggestionsRead = early(restTurn.then(() => indexGenRead).then((indexGen) =>
    // The mix is always counted by label, so no switch decides it and none rides in the key.
    // The UTC day rides in the key: the New in shelf's window (new cards for your decks C1) moves at midnight, and a set
    // entering it must not wait out an entry stored the day before.
    perf.timed("suggestions", () => cacheForUser(userId, [...SUGGESTIONS_KEY, id, indexGen, new Date().toISOString().slice(0, 10)], () =>
      loadDeckSuggestions(id, userId),
    // A shelf whose chosen-build read failed is a fallback, served but never stored (engine plan A4); so is a payload
    // whose New in read failed (new cards for your decks C1).
    { store: (v) => !v.buildFellBack && !v.newInFellBack },
    ))));
  // New cards for your decks (G2): the newest set in its window, for Suggested changes' New in chip on any deck. One small
  // catalog read beside the others; a failure offers no chip rather than failing the page.
  const recentSetRead = early(restTurn.then(() => perf.timed("recentSet", () => loadRecentSet(new Date().toISOString().slice(0, 10)))).catch((error) => {
    reportSurvived("deck.recent-set", error);
    recordSoftFailure();
    return null;
  }));
  // The move-card picker lists every other deck by name, as it always has.
  // The notes read is its own, uncached read, outside the two cached ones above (a write revalidates the
  // route, and nothing cached holds a note).
  const notesRead = early(detailRead.then((d) => (d ? perf.timed("notes", async () => readDeckNotes(id, userId, { commanderOracleId: d.commander.oracleId, partnerOracleId: d.partner?.oracleId ?? null }, await storeRead)) : null)));
  const allDecksRead = early(perf.timed("listDecks", () => listDecksWithStats(userId, "name")));
  // The reader's shelves, for the header menu's Move (the deck's own shelf rides on its list row).
  // A failed read costs the menu its Move row and nothing else.
  const foldersRead = early(perf.timed("folders", () => listFolders(userId)).catch((error) => {
    reportSurvived("deck.folders", error);
    return null;
  }));
  // The reader's own friend deck rules, for the header menu's Hidden from friends (friend decks README 4). A failed
  // read costs the menu that row and the header its mark, nothing else.
  const friendPrefsRead = early(perf.timed("friendDeckPrefs", () => loadFriendDeckPrefs(userId)).catch((error) => {
    reportSurvived("deck.friend-prefs", error);
    return null;
  }));
  // Settings › Wishlist's switch, for the header menu's Keep off my wishlist (cart on your wishlist, M1). A failed read
  // costs the menu that row, nothing else, and is reported.
  const wishlistOnRead = early(perf.timed("wishlistSync", () => readWishlistSync(userId)).catch((error) => {
    captureServerError("deck-page.wishlist-sync-read", error);
    return false;
  }));
  // The deck's strategy and its focus, uncached: a card edit revalidates this page, and the
  // block's +N / −N counts the list as it stands. A failed read costs the block, nothing else.
  const strategyRead = early(restTurn.then(() => perf.timed("strategy", () => loadDeckStrategy(userId, id))).catch((error) => {
    reportSurvived("deck.strategy", error);
    return null;
  }));
  // Whether the Tuning landing's how-to intro draws folded (R5c G1), per account and uncached: the run that sets it
  // revalidates nothing, so a cached payload would hold the panel open. A failed read draws it open, as for a new reader.
  const tuningIntroRead = early(perf.timed("tuningIntro", () => readTuningIntroSeen(userId)).then((at) => at !== null, (error) => {
    captureServerError("deck-page.tuning-intro-read", error);
    return false;
  }));
  // Whether the deck tour is still to come (walkthroughs PR D), per account and uncached, like the intro above. A failed
  // read shows no tour: a reader who has spent it is never shown it again by an outage.
  const pageToursRead = early(perf.timed("pageTours", () => readPageTours(userId)).catch((error) => {
    captureServerError("deck-page.page-tours-read", error);
    return null;
  }));
  const gamesRead = early(perf.timed("games", () => listDeckGames(id, userId)));
  // Who sat across the table, and the matchups drawn from it (Social R3). Never throws: a failed read draws no
  // Matchups and no `vs` lines, and the games stand as they were.
  const opponentsRead = early(gamesRead.then(async (g) => { const store = await storeRead; return perf.timed("opponents", () => loadDeckOpponents(id, userId, g, store)); }));
  // The game log's seats from a Rule 0 table (plan §PR 8), when `Log this game` brought the reader here. Read per
  // request and outside every cached payload: it is one table's seating right now. Any mismatch (not seated, the
  // table closed, another deck in the seat) or a failed read is null, and the Games tab opens as it always has.
  const prefillTable = logPrefillTable(query);
  const prefillRead = prefillTable === null
    ? null
    : early(perf.timed("tablePrefill", () => tablePrefill(userId, prefillTable, id, logPrefillGame(query))).catch((error) => {
      reportSurvived("deck.table-prefill", error);
      return null;
    }));
  // Not swallowed, unlike the price and availability reads below. Those degrade to a missing
  // ornament; a ledger that quietly vanished would tell the player their passes are gone, which is
  // a lie about deck state.
  const fillPassesRead = early(perf.timed("fillPasses", () => readFillPasses(id, userId)));
  // Not swallowed either, and for the stronger version of the same reason: a failed read would
  // take the to-do card's pending row away, and a deck with pending changes and no row offers no
  // route to Review, where a commit is made, at all.
  const draftRead = early(perf.timed("draft", async () => loadDraftState(id, userId, await storeRead)));
  // v0 (precons PR 6b): a linked deck's precon list, read from `precon_cards` and never a version.
  // Started here with no test of the link first, because the read IS the test: owner-scoped, and an
  // unlinked deck joins no row. A failed read draws no v0, rather than failing the deck.
  const originRead = early(perf.timed("preconOrigin", () => readDeckOriginAndStart(userId, id)).catch((error) => {
    reportSurvived("deck.precon-v0", error);
    // not a fallback: v0 is drawn beside the history, never part of it.
    console.error("precons: the deck's v0 could not be read", error);
    return null;
  }));
  // Upgrade precon on the deck page (addendum A2c): the band's gate, panel and owned count, read on every visit, chained on v0 so
  // only a deck with a precon origin pays. A failed read draws no band, as an unlinked deck draws none.
  const deckUpgradeRead = early(originRead.then((o) => perf.timed("deckUpgrade", () => readDeckUpgrade(userId, id, o, env))).catch((error) => {
    reportSurvived("deck.upgrade-band", error);
    console.error("precons: the deck page's upgrade band could not be read", error);
    return null;
  }));
  // The rail rides the deck's own `Versions` tab, so its rows are part of this page. v1's delta is
  // counted against v0 when v0 is drawn apart; a started deck's first version IS v0, and has none.
  const versionsRead = early(perf.timed("versions", () => listVersions(
    id, userId, originRead.then((o) => (o && o.summary.startVersionId === null ? o.cards : null)),
  )));
  // "Kept for this deck"'s Set picker (H35, PR 2) — the same cached, unscoped list
  // help-me-choose's intake form reads. Degrades to an empty picker rather than failing the page.
  // The Set picker lives inside Suggested changes' panel alone (`builder-shell.tsx`), on the Tuning tab, which always
  // draws (its switch and Suggested changes' are retired), so this read runs on every page render.
  const printedInSetsRead = early(restTurn.then(() => perf.timed("printedInSets", () => loadCommanderPrintings().then((x) => x.sets))).catch((error) => {
    reportSurvived("deck.printed-in", error);
    return [];
  }));
  const detail = await detailRead;
  // A Try it (`?tool=`) aimed at a deck that is gone since its card rendered lands on `/decks`, with no halo, rather
  // than on the not-found page (discovery R2, STATES-showcase-reference: "Deck gone since render", L2).
  if (!detail && query[TOOL_PARAM] !== undefined) redirect("/decks");
  if (!detail) notFound();
  // The commander's art, asked for NOW. The header draws it as a CSS background, which the browser
  // fetches only once the page's markup has streamed and its style is computed, behind every other
  // read below. It is the one image above the fold, so it gets a preload at high priority the moment
  // its URL is known (Hugh, 2026-09-28: it loaded after the cards beneath it).
  if (detail.commander.artCropUri) {
    preload(detail.commander.artCropUri, { as: "image", fetchPriority: "high" });
  }

  // STAGE A IS BOUNDED TO THE CRITICAL PATH. These three are awaited only at the very end, behind
  // the last wave's ~450ms, so starting them after the guard costs nothing — and starting them at
  // t0 put eleven reads in flight against pg's ten-connection pool, which measured as the page's
  // first byte arriving ~120ms later than before this reordering.
  // The header's bracket chip, from the analysis already stored for this deck. It computes nothing
  // (see `readStoredPermits`), and a failed read draws no chip, which is what an unread deck draws
  // anyway.
  const storedPermits = carried.then(() => perf.timed("storedPermits", () => readStoredPermits(id, userId))).catch((error) => {
    reportSurvived("deck.permits", error);
    return undefined;
  });
  // The header's notice tag, read WITH the page so it paints with the header rather than arriving
  // after it. A failed read draws no tag, as a deck with no notices does; the shell reads again
  // after mount in that case.
  const initialNotices = carried.then(() => perf.timed("notices", async () => loadDeckNotices(id, userId, await storeRead))).catch((error) => {
    reportSurvived("deck.notices", error);
    return null;
  });
  // The deck's tokens start with the rest of the wave and are awaited where the page is assembled. Off,
  // nothing is read at all. `loadDeckTokens` never rejects: a failed read is a value the group draws.
  // The makers draw the art the deck's own rows draw (an owned or picked printing), so the read waits for the
  // detail that resolved it; a deck that is not the reader's has no detail and reads absent.
  // The precon arrival strip's read, on the one navigation "Start a deck from this" made. Owner-
  // scoped in its own SQL, so it starts here with the rest and is awaited only where it is drawn.
  const preconArrivalRead = arrivedFromPrecon(query[PRECON_ARRIVAL_PARAM])
    ? early(perf.timed("preconArrival", () => readPreconArrival(userId, id)))
    : null;
  // The receipt of the add that began this start (`?added=<entry>`, beside `from=precon`). The id is a claim off the
  // URL: the read answers only for the reader's own unreverted precon entry, and draws nothing otherwise.
  const preconAddedParam = query[PRECON_ADDED_PARAM];
  const preconAddReceiptRead = arrivedFromPrecon(query[PRECON_ARRIVAL_PARAM]) && typeof preconAddedParam === "string"
    ? early(perf.timed("preconAddReceipt", () => readPreconAddReceipt(userId, preconAddedParam, id)).catch((error) => {
      reportSurvived("deck.precon-receipt", error);
      return null;
    }))
    : null;
  // The ticked import's receipt (no-collection entry S10): `?added=<entry>` beside `imported=1`. The same one-time
  // claim, read only for the reader's own add written for this deck; a failed read draws the plain strip.
  const importAddReceiptRead = arrivedFromImport(query[IMPORTED_PARAM]) && typeof preconAddedParam === "string"
    ? early(perf.timed("importAddReceipt", () => readImportAddReceipt(userId, preconAddedParam, id)).catch((error) => {
      reportSurvived("deck.import-receipt", error);
      return null;
    }))
    : null;
  // The precon link's doors (R3): an unlinked deck's suggestion and the Versions foot row's picker,
  // counted at read and never stored (lock 2). Owner-scoped in its own SQL. A failed read draws
  // neither door, as a linked deck does, rather than failing the deck.
  const preconLinkRead = early(perf.timed("preconLink", () => readDeckPreconLink(userId, id)).catch((error) => {
    reportSurvived("deck.precon-link", error);
    // not a fallback: an ornament drawn beside the page, never cached in it.
    console.error("precons: the deck's link could not be read", error);
    return null;
  }));
  // The suggestions the reader closed, beside the link rather than after it.
  const dismissedRead = readDismissedSuggestions(userId, id).catch((error) => {
    reportSurvived("deck.dismissed", error);
    return new Set<string>();
  });
  const tokensRead = early(Promise.all([detailRead, storeRead]).then(([d, store]) => (d
    ? perf.timed("deckTokens", () => loadDeckTokens(id, userId, new Map([
      ...d.cards.map((c) => [c.oracleId, { imageUri: c.imageUri ?? null, name: printedNameOf(c) }] as const),
      ...[d.commander, d.partner].filter((c) => !!c).map((c) => [c!.oracleId, { imageUri: c!.imageUri ?? null, name: c!.printedName ?? c!.name }] as const),
    ]), store))
    : ({ status: "absent" } as const))));
  // The Maybeboard's cards: the owner's own deck only (no detail, no box). A failed read draws no box rather than a failed deck.
  const maybeRead = early(detailRead.then((d) => (d
    ? perf.timed("deckMaybe", () => loadMaybeCards(userId, id, storeRead)).catch((error) => {
      reportSurvived("deck.maybeboard", error);
      console.error("maybeboard: the box could not be read", error);
      return null;
    })
    : null)));
  // Per-deck card tags: the owner's own deck only, as the Maybeboard. A failed read draws no Tags row and no By tag
  // rather than a failed deck.
  const tagsRead = early(detailRead.then((d) => (d
    ? perf.timed("deckCardTags", () => loadDeckCardTags(userId, id)).catch((error) => {
      reportSurvived("deck.card-tags", error);
      console.error("card tags: the deck's tags could not be read", error);
      return null;
    })
    : null)));
  // The swap tools (retired switch, always on) reach every surface through one provider, which marks
  // against this limit.
  const shoppingLimitRead = early(perf.timed("shoppingLimit", () => readShoppingLimit(id, userId)));


  // `total`, not `built`, and the same figure the strip is measured against:
  // unresolved lines hold the slots they arrived on, so a deck whose only gap
  // is two lines we could not name has no last slots to rank candidates for.
  const openSlots = deckBodySize(detail.partner !== null) - detail.total;

  // One price rule for both waves: the deck's held printing picks ride in the same statement (deck printings), so a picked
  // card is priced as the buy tag rules, its pick when in stock, else today's figure. A failed read prices nothing.
  const pricesOf = (oracleIds: string[]) => perf.timed("prices", async () => loadPrices(
    [...new Set(oracleIds)], await pricePicksRead, [], await storeRead,
  )).catch((error) => {
    reportSurvived("deck.prices", error);
    return null;
  });
  // The commanders too (H28): an unowned or spoken-for commander is on the Shopping list, and its row carries a price like
  // every other row there.
  const pricedRead = early(pricesOf([
    ...detail.cards.map((c) => c.oracleId),
    detail.commander.oracleId,
    ...(detail.partner ? [detail.partner.oracleId] : []),
  ]));

  // A pair's legal pool is the union of both identities, the same union
  // `ownedColorLegalPool` filters the suggestion pool by.
  const commanderIdentity = [
    ...new Set([
      ...detail.commander.colorIdentity,
      ...(detail.partner?.colorIdentity ?? []),
    ]),
  ];

  // THE STRIP COUNTS BY LABEL (LABEL_ROLE_COUNTS retired, Hugh 2026-10-31): the Jobs card's own tally, over the rows it
  // reads. The map covers the cards the page holds (a search result or a resolved row is not among them, and falls back to
  // card.role in the toast): the deck's (already read) and the version a draft compares to here, and the suggestions and
  // candidates a reader can add once the rest lands. Null (the deck's read failed) counts by `card.role`, and then the
  // targets must be the classifier's too, or the strip grades classifier counts against `label_*` targets.
  const labelsRead = early((async () => {
    const [draft, base] = await Promise.all([draftRead, statsJobsRead]);
    // The figures the version held, for the `was n` line in the mix cells. Read only when there is a draft to compare
    // against, and through the same counter the strip itself uses: two folds would put two different decks in one cell.
    const versionShape = hasChanges(draft) && draft.version
      ? await perf.timed("versionShape", () => loadVersionShape(draft.version!.id))
      : null;
    const inDeck = new Set(detail.cards.map((c) => c.oracleId));
    const dropped = (versionShape ?? []).flatMap((c) => (c.oracleId !== undefined && !inDeck.has(c.oracleId) ? [{ oracleId: c.oracleId, typeLine: c.typeLine }] : []));
    const droppedRows = base && dropped.length > 0 ? await perf.timed("labelRowsVersion", () => loadJobRows(dropped)) : {};
    const settled = settleLabelRead([base, droppedRows], [...inDeck, ...dropped.map((c) => c.oracleId)]);
    // Counted again by the rest over the rows it settles on, so the strip and its `was n` line never count two ways.
    const wasCounts = (rows: typeof settled.rows) => (versionShape ? roleCounterFor(rows)(versionShape) : undefined);
    return { rows: settled.rows, queried: settled.queried, wasCounts };
  })());

  // EVERYTHING BEHIND THE LIST: what Tuning offers, the last N's pool, the combo marks and the status line's near combos.
  // Started here and awaited below, unless this open streams it.
  const restRead = early((async (): Promise<DeckRest> => {
    await restTurn;
    const [
      { suggestions, degraded, shoppingFigures, mix },
      { ranked, ownedArt },
      printedInSets,
    ] = await Promise.all([
        suggestionsRead,
        // The one read in this wave that needs the detail: the commander ids key it. Read the ranked
        // support list only when the strip can render. A completed deck (openSlots ≤ 0) would never
        // show the strip, so the query would be pure waste — skipping it saves a join on every
        // committed-deck page load. The in-deck filter belongs to listLastSlotsCandidates, not here:
        // passing detail.cards as coveredOracleIds would apply the role-coverage exclusion to them,
        // which is a different exclusion with a different meaning.
        openSlots > 0
          ? perf.timed("synergy", async () => {
              const read = await readDeckSynergy(userId, detail.commander.oracleId, detail.partner?.oracleId ?? null);
              // The art a candidate is drawn with, so the Top-off hover shows the printing card details opens
              // (the owned copy, else the printing an unowned card opens on). `readSynergyCards` carries the
              // catalog's one arbitrary printing per card. Read here, inside the synergy read's own slot in the wave, so it overlaps the
              // other reads rather than following them; overlaid below at the draw, not in the cached
              // loader `/commanders/[slug]` shares.
              const art = await perf.timed("topOffArt", async () => chainArt(userId, null, read.map((c) => c.oracleId), await storeRead));
              return { ranked: read, ownedArt: art };
            })
          : { ranked: [], ownedArt: new Map<string, string>() },
        printedInSetsRead,
      ]);

    // The whole pool the top-off list offers, in rank order and uncapped — the
    // cap belongs to the selection, not to the list. TWO exclusions: a card the
    // deck already holds, because a row the player cannot tick is a row the list
    // has no reason to draw; and a card whose synergy is negative, which is EDHREC
    // arguing against the card under a heading that offers it. Both live in
    // `listLastSlotsCandidates`, which is where the reasoning for each one is.
    const inDeckOracleIds = new Set(detail.cards.map((r) => r.oracleId));
    const candidateCards = listLastSlotsCandidates({ ranked, inDeckOracleIds });
    // Why the pool is empty, when it is. An empty list has two causes now and the
    // strip's shipped sentence only describes one of them — see
    // `poolEmptiedByNegativeCut`.
    const allNegative = poolEmptiedByNegativeCut({ ranked, inDeckOracleIds });

    // Sequential, not part of the Promise.all above: the suggestion and candidate
    // oracle ids come out of those calls, so there is nothing to price until they
    // resolve. Availability is the exception: the page's one read (`availabilityRead`)
    // started with the request over the whole collection, so it waits on nothing here.
    //
    // The price read is scoped to the unowned half of the candidate list: only an unowned row draws a
    // BuyTag, so pricing an owned candidate buys nothing. Availability is looked up for the owned
    // half only (`loadAvailability` is driven by the collection, so an unowned id is never in it),
    // and `excludeDeckId` is the deck being built, so its own claims do not count against its own
    // candidates.
    //
    // The Consider tiles take their markers from this same read, rather than from
    // the cached suggestions payload: a claim is point-in-time — another deck of
    // the reader's own can commit and change it — so it must not be stored, and
    // the candidates already ask the same question from the same vantage.
    //
    // Both are swallowed. A failed price read degrades to bare rows and a failed
    // availability read to no markers, rather than taking the builder down — the
    // same treatment search-action.ts gives availability.
    // THE MAYBEBOARD'S CARDS THE POOL LACKS (top-off refresh T1): the list's first group is every legal card on the box
    // that is not in the deck, EDHREC-ranked or not. The box read started with the detail, so this waits on little; the
    // ids ride the price read below and the card rows read, and `maybeExtras` turns them into candidates after the wave.
    const openMaybe = openSlots > 0
      ? ((await maybeRead) ?? []).filter((m) => !m.notLegal && !inDeckOracleIds.has(m.oracleId))
      : [];
    const ownedIds = [
      ...new Set([
        ...candidateCards.filter((c) => c.owned).map((c) => c.oracleId),
        ...openMaybe.filter((m) => m.owned).map((m) => m.oracleId),
        ...suggestions.filter((s) => s.owned).map((s) => s.oracleId),
      ]),
    ];
    // THE CARD-NOTE FACTS, for the whole pool in ONE statement.
    //
    // `loadCandidateFacts` has had no caller since it landed — the same shape as
    // `cachedDeckProfile` before PR 1b and `commitVersion`'s snapshot before PR 3b:
    // a payload built, tested and never reached. Round 4's card note draws these,
    // and it cannot be built against a loader nothing calls.
    //
    // BATCHED, because the alternative does not ship. Measured on staging with
    // `pnpm measure:facts-cost`: one statement for a 480-candidate pool is
    // 177-192ms, where the same work candidate by candidate is ~195ms each — 91
    // to 95 seconds for the pool, 480 to 540 times more.
    //
    // In the same `Promise.all` as the price and availability reads rather than
    // after them: it needs only the candidate ids, which are already resolved, so
    // sequencing it later would add its latency to theirs for nothing.
    //
    // Swallowed like its neighbours. A failed facts read degrades to rows with no
    // note, which is the state the round draws for a card that has no facts
    // anyway — never the builder going down.
    const [priced, availability, candidateFacts, completions, considerRead, inDeckCombos, nearCombos, topOffRows, strategy, recentSet] = await Promise.all([
      // What the list's own price read did not ask for (it covers the deck's cards and commanders): the suggestions, every
      // candidate, owned ones included (a held copy is a buy at a new copy's price, held-copies.md H1/H2, and which owned
      // card is held is not known until availability resolves), and the Maybeboard's.
      pricesOf([
        ...suggestions.map((s) => s.oracleId),
        ...candidateCards.map((c) => c.oracleId),
        ...openMaybe.map((m) => m.oracleId),
      ]),
      // The page's one read, started with the request (above); only `.get` is used on it.
      ownedIds.length > 0 ? availabilityRead : null,
      // BOTH POOLS IN ONE READ, which is 8b widening the read 8a scoped to the candidates.
      //
      // `DeckSuggestion` now DECLARES `facts`, so the Add panel's tiles are forced to read it
      // rather than inheriting it untyped through a spread — the dead-payload shape 8a refused
      // to ship halfway. The two pools overlap heavily and `loadCandidateFacts` dedupes its ids,
      // so asking once costs less than asking twice for a set that is mostly the same.
      perf.timed("candidateFacts", () => loadCandidateFacts(
        [...candidateCards.map((c) => c.oracleId), ...suggestions.map((s) => s.oracleId)],
        detail.cards.map((c) => c.oracleId),
      )).catch((error) => {
        reportSurvived("deck.combos", error);
        return null;
      }),
      // STATES 2 AND 3: which candidates complete a two-card combo already half-built in this
      // deck. Swallowed like its neighbours — a failed read draws rows with no clause, which is
      // what a card with no combo already looks like, and is never the builder going down.
      //
      // The COMMANDERS are passed separately from the deck's cards because §4.3b's rule 3 says
      // so: a commander counts as held, and it is a column on `decks` rather than a `deck_cards`
      // row, so a read taking only the list would miss every combo the commander is half of.
      perf.timed("completions", () => loadCompletionPartners({
        deckOracleIds: detail.cards.map((c) => c.oracleId),
        commanderOracleIds: [
          detail.commander.oracleId,
          ...(detail.partner ? [detail.partner.oracleId] : []),
        ],
        // BOTH LISTS IN ONE READ. The Add panel's suggestions and the Last 31's candidates are
        // two different rankings over the same question, and asking twice would pay the join
        // twice for an overlapping set of ids.
        candidateOracleIds: comboLookupIds(candidateCards, suggestions),
      })).catch((error) => {
        reportSurvived("deck.candidate-combos", error);
        return null;
      }),
      // THE CONSIDER FILTER's labels (card labels item 7), for the suggestion ids alone, in one read.
      // Here, AFTER the cached payload resolved and outside its entry, because a label publish moves
      // nothing that entry's key carries. Swallowed like its neighbours: a failed read filters nothing.
      perf.timed("considerLabels", () => considerLabels({
        suggestionIds: suggestions.map((s) => s.oracleId),
      }, considerLabelDeps())).catch((error) => {
        reportSurvived("deck.consider-labels", error);
        return null;
      }),
      // THE ROW'S COMBO MARK: each card's two-card combo partner already in this deck, the commanders counted (rule 3). Started with the
      // detail (above), cached by its inputs; swallowed like its neighbours: a failed read draws no mark.
      inDeckCombosRead,
      // Combos one piece away (above); null when it failed.
      nearCombosRead,
      // THE TOP-OFF LIST'S ROLES AND THE MAYBEBOARD'S IDENTITIES, in one statement over the pool and the box
      // (`top-off-cards.ts`). Swallowed like its neighbours: a failed read draws every row under Threats & synergy and
      // no Maybeboard-only rows.
      openSlots > 0
        ? perf.timed("topOffCards", () => readTopOffCardRows([...candidateCards.map((c) => c.oracleId), ...openMaybe.map((m) => m.oracleId)])).catch((error) => {
          reportSurvived("deck.top-off-cards", error);
          return null;
        })
        : null,
      strategyRead,
      recentSetRead,
    ]);

    // Owned tiles only, for the reason the read above is scoped that way: an
    // unowned oracle id can never come back from the collection.
    //
    // A role-gap pick whose fresh label names no job of the role it fills is left out here
    // (`filterConsider`). Never an EDHREC pick, and never a card with no fresh label. The ids it
    // drops were priced above with the rest, which costs a row in a read already made.
    const pricedSuggestions = applyConsiderLabels(suggestions, considerRead).map((s) => ({
      ...priceRow(s, priced, id),
      availability: s.owned ? (availability?.get(s.oracleId) ?? null) : null,
      // The card note's facts, on the tile rather than in a map beside it — same reason the
      // price and the availability figures are attached here, and same `null` for a failed
      // read as for a card that carries nothing. Both render as no note at all.
      //
      // REQUIRED on `DeckSuggestionWithFacts`, which is what `BuilderShell` takes: deleting
      // this line fails typecheck rather than silently drawing no note on any Consider tile.
      // An optional field closed that hole only for as long as somebody remembered.
      facts: candidateFacts?.get(s.oracleId) ?? null,
      // Declared on the suggestion type, so a consumer is forced to read it rather than
      // inheriting it untyped through this spread — the dead-payload shape the note above
      // refuses. (`comboPartner` is still optional on `DeckSuggestion` itself; that is sub-
      // project 3's field and its own chain, not this round's to change.)
      comboPartner: comboFor(s.oracleId, completions),
    }));

    // Attached here for the same reason `priceRow` above attaches its figure:
    // the row component then reads a field rather than doing two map lookups per
    // render, and BuilderShell takes one list rather than a list plus two maps.
    // The candidates with their art, price, availability, card-note facts and combo partner attached, each on the row
    // rather than in a map beside it (`assembleTopOffCandidates`, shared with the landing demo's exporter).
    const topOffPool = [
      ...candidateCards,
      ...maybeExtras({
        maybe: openMaybe,
        poolIds: new Set(candidateCards.map((c) => c.oracleId)),
        inDeckOracleIds,
        rows: topOffRows,
        deckIdentity: [...detail.commander.colorIdentity, ...(detail.partner?.colorIdentity ?? [])],
      }),
    ];
    const candidates: TopOffCandidateWithFacts[] = assembleTopOffCandidates({
      candidateCards: topOffPool, ownedArt, priced, availability, candidateFacts, completions, roles: topOffRoles(topOffRows),
    });

    // WHAT THIS DECK IS COMPARED TO, taken off the suggestions payload rather than resolved
    // again here. `loadDeckSuggestions` already ran in the first wave above and already built
    // this exact mix for its own shelf headers, so reading it back costs nothing and makes the
    // strip and the Add panel agree BY CONSTRUCTION rather than by two readers happening to
    // reach the same basis. A `loadDeckProfile` here would have assembled bracket flags, the
    // Spellbook aggregation, tutor classification and the staples join to produce five integers
    // the page was already holding.
    // The deck's rows and the draft's version are read already (`labelsRead`); one more read for the cards they do not cover.
    const labels = await labelsRead;
    const offered = [...pricedSuggestions, ...candidates];
    const known = new Set(labels.queried ?? []);
    const unread = offered.filter((c) => !known.has(c.oracleId)).map((c) => ({ oracleId: c.oracleId, typeLine: c.typeLine }));
    const more = labels.rows && unread.length > 0 ? await perf.timed("labelRowsExtra", () => loadJobRows(unread)) : {};
    const all = settleLabelRead([labels.rows, more], [...(labels.queried ?? []), ...offered.map((c) => c.oracleId)]);
    return {
      suggestions: pricedSuggestions,
      degraded,
      shoppingFigures,
      printedInSets,
      candidates,
      candidatesAllNegative: allNegative,
      strategy,
      recentSet: recentSet ? { name: recentSet.name, lastDay: recentSet.lastDay } : null,
      nearCombos,
      comboMarks: deckComboMarks(inDeckCombos),
      mix: all.classifierTargets ? await loadDeckMix(id, userId, "classifier") : mix,
      labelRows: all.rows,
      labelQueried: all.queried,
      wasCounts: labels.wasCounts(all.rows),
    };
  })());

  // THE LIST'S OWN READS: what the header, the to-do card, the mix and the card list draw.
  const [allDecks, games, fillPasses, draft, versions, deckOpponents] = await Promise.all([
    allDecksRead, gamesRead, fillPassesRead, draftRead, versionsRead, opponentsRead,
  ]);

  // Summarised here rather than in the panel: the function is pure and this is
  // already a server component, so aggregating on the client would ship the
  // work to the browser for nothing.
  const gameSummary = summarizeGames(games);

  const [priced, labels] = await Promise.all([pricedRead, labelsRead]);
  // Attached here, server-side, on lists that are being built anyway — so no
  // component below does a map lookup during render, and BuilderShell takes one
  // extra scalar rather than a collection across the boundary. The deck's rows and commanders,
  // priced; their combo marks come with the rest (`comboMarks`). Extracted so the landing demo's
  // exporter (PR 6b) can assemble the same rows (`assemble-cards.ts`). The suggestions below take
  // the same price rule through `priceRow`.
  const { cards, commander, partner } = assembleDeckCards({ deckId: id, detail, priced, inDeckCombos: null });
  // First-run: user's only deck and it has no cards yet.
  const firstRun = allDecks.length === 1 && detail.built === 0;

  // Try it's one-time `?tool=` (discovery R2, E11): a deck tool whose switch is on for this reader opens its tab
  // and view, and the shell lands on its target. Anything else is null, and the shell strips it with no halo.
  const landing = deckToolLanding(query[TOOL_PARAM], (name) => SWITCH_FLAGS[name](env));
  // A token per server render that carries `?tool=`: a client navigation to the same deck with a new (or the same)
  // `?tool=` re-renders the page and moves it, and `LandingKeyed` remounts the deck's builder and providers for it; a render without one is
  // null and keeps the builder as it is.
  const landingRequest = query[TOOL_PARAM] === undefined ? null : randomUUID();
  // Undefined when the read FAILED: no chip either way, but the tab must not take a failure for a
  // deck that was never analyzed (`holdsOpening`'s `analyzed`).
  const storedRead = await storedPermits;
  const storedBracket = storedRead ?? null;
  const notices = await initialNotices;
  // Started in stage A; see `shoppingLimitRead` there.
  const shoppingLimit = await shoppingLimitRead;
  const thisDeck = allDecks.find((d) => d.id === id);
  const folders = await foldersRead;
  const friendPrefs = await friendPrefsRead;
  const tuningIntroSeen = await tuningIntroRead;
  const toursSeen = await pageToursRead;
  const wishlistKeep = (await wishlistOnRead) && thisDeck ? { kept: thisDeck.offWishlist === true } : undefined;
  const friendHide = friendPrefs && thisDeck ? { hidden: thisDeck.hiddenFromFriends === true, prefs: friendPrefs } : undefined;
  const publicLink = publicDeckLinksEnabled(env) && thisDeck ? { token: thisDeck.publicToken ?? null } : undefined;
  const shelf = folders && thisDeck
    ? {
        folders: folders.map(({ id: folderId, name }) => ({ id: folderId, name })),
        folderId: thisDeck.folderId,
        folderName: thisDeck.folderName,
      }
    : undefined;
  // The rest streams behind the list on a plain open of a deck with cards (`plain`, above).
  const streams = plain && detail.cards.length > 0;
  const whole = streams ? null : await restRead;
  // The strip's targets on the list's own frame; the classifier's when the labels could not be read, as the counts are then.
  const mix = whole
    ? whole.mix
    : (labels.rows !== null && (await listMixRead)) || (await loadDeckMix(id, userId, "classifier"));
  const shell = (
    <DeckStage
      // One builder per deck: a client navigation to another deck reuses this element, and its
      // state (the tab, the list's Stats panel) would otherwise carry across. The providers
      // around it are keyed per deck only while their switches are on.
      key={id}
      // Streamed behind the list on a plain open; every other open waits for it here, as the page always did.
      rest={whole ?? restRead}
      mix={mix}
      labelRows={labels.rows}
      labelQueried={labels.queried}
      deck={{ ...detail, cards, commander, partner }}
      shelf={shelf}
      flipDecks={allDecks.map((d) => ({ id: d.id, name: d.name, createdAt: d.createdAt.getTime(), lastPlayedAt: d.lastPlayedAt?.getTime() ?? null, sortPosition: d.sortPosition ?? null }))}
      flipFacts={Object.fromEntries(allDecks.map((d) => [d.id, openFactsOf(d)]))}
      friendHide={friendHide}
      publicLink={publicLink}
      wishlistKeep={wishlistKeep}
      newestAsOf={priced?.newestAsOf ?? null}
      // Derived here and passed as a form, never as a clock. provenanceForm
      // compares against `now`, so calling it again in the browser could flip
      // `behind` between the server render and hydration.
      provenance={priced?.newestAsOf ? provenanceForm(priced.newestAsOf, new Date()) : null}
      firstRun={firstRun}
      commanderIdentity={commanderIdentity}
      fillPasses={fillPasses}
      draft={draft}
      wasCounts={labels.wasCounts(labels.rows)}
      games={games}
      gameOpponents={deckOpponents ? opponentsWire(deckOpponents) : null}
      gameSummary={gameSummary}
      versions={versions}
      // The receipts' parameters (`imported`, `printings`, `from`, `added`, `updated`, `archidekt`) are read here once.
      // The shell holds what they said for the visit and takes them off the address, so a refresh or a
      // bookmark brings no receipt (`useVisitReceipts`).
      arrivedFromImport={arrivedFromImport(query[IMPORTED_PARAM])}
      arrivedFromLink={arrivedFromImport(query[IMPORTED_PARAM]) ? readArrivedFromLink(query[ARCHIDEKT_PARAM]) : null}
      // `?from=precon`: the one navigation "Start a deck from this" made.
      preconArrival={preconArrivalRead ? await preconArrivalRead : null}
      preconAddReceipt={preconAddReceiptRead ? await preconAddReceiptRead : null}
      importAddReceipt={importAddReceiptRead ? await importAddReceiptRead : null}
      // A linked deck gets neither door: no suggestion (lock 2). Its link is drawn in Versions as v0
      // (precons PR 6b), and on the open precon with Unlink (PR 6a-2).
      preconLink={await preconLinkRead.then(async (l) => {
        if (!l || l.linked !== null) return null;
        // A suggestion the reader closed stays closed, on the account (deck messages A11): per deck and precon.
        const closed = l.suggestions.length > 0 ? await dismissedRead : null;
        return { suggestions: closed ? dropDismissed(l.suggestions, closed) : l.suggestions, picker: l.picker };
      })}
      preconOrigin={(await originRead)?.summary ?? null}
      deckUpgrade={await deckUpgradeRead}
      deckUpgradeArt={[detail.commander, ...(detail.partner ? [detail.partner] : [])].map((c) => [c.oracleId, c.imageUri] as [string, string | null])}
      // Deck printings: the strip's printing clauses, from the same one navigation.
      arrivalPrintings={readArrivalPrintings(query[PRINTINGS_PARAM])}
      updateArrival={readUpdateArrival(query[UPDATED_PARAM])}
      notesData={await notesRead}
      statsData={{
        jobs: await statsJobsRead,
        lands: await statsLandsRead,
        sources: await statsSourcesRead,
        average: await statsAverageRead,
        commanders: [detail.commander, ...(detail.partner ? [detail.partner] : [])].map((c) => ({
          cmc: c.cmc ?? 0,
          typeLine: c.typeLine,
          manaCost: c.manaCost,
          colorIdentity: c.colorIdentity,
          quantity: 1,
        })),
      }}
      tuningIntroSeen={tuningIntroSeen}
      gamePrefill={prefillRead ? await prefillRead : null}
      // The cross-deck Games view's rows land on a game (`?tab=games&game=<id>`): validated here, ringed by the Games tab.
      gameLanding={gameLandingId(query)}
      // A game from /play's result (`?tab=games&players=N&result=...`): validated here, filled in by the Games tab.
      gameQuick={quickLogPrefill(query)}
      asksWin={await asksWinRead}
      refineStrategy={await refineRead}
      suggestedChangesV2
      initialNotices={notices}
      // The tile's `!` asks for the sheet (`noticesHref`). The shell opens it on arrival and strips
      // the parameter, so a refresh lands on the deck alone.
      openNoticesOnArrival={readNoticesArrival(query[NOTICES_PARAM])}
      storedPermits={storedBracket}
      storedPermitsUnknown={storedRead === undefined}
      landing={landing}
      landingRequest={landingRequest}
      // `?panel=`: the ?'s way back to Shopping, Stats or Notes (About PR 6a); the builder reads it on the deck tab only.
      initialBody={readDeckBody(query[BODY_PARAM])}
      // Consider is a Tuning tool (tool discovery B2): a Consider landing or the retired `?tab=consider` opens it there, and `?tab=refine` opens Refine strategy.
      initialHubTool={landing ? landing.lands.tool ?? null : readHubTool(query[TAB_PARAM])}
      initialView={initialBuilderView(
        landing?.lands.tab ?? readBuilderView(query[TAB_PARAM]),
        // A linked brew's Versions tab holds v0 (K14), so a URL naming it lands there.
        versions.length + ((await originRead)?.summary.startVersionId === null ? 1 : 0),
      )}
    />
  );
  // I got it: the Shopping rows' tags open its confirm. Keyed per deck, so an open confirm never carries to another deck's page.
  const bought = <GotItProvider key={id} deckId={id}>{shell}</GotItProvider>;
  const tooled = <SwapToolsProvider deckId={id} deckName={detail.name} storedLimitCents={shoppingLimit}>{bought}</SwapToolsProvider>;
  // Second commander (#491): a single commander with a pair ability, in a deck the add can still write (the body
  // is 99 or fewer, the candidates read's own bound), is offered the box on its card details.
  const addPartner = addPartnerOffer(detail.commander, detail.partner !== null, detail.cards.reduce((n, c) => n + c.quantity, 0));
  // Change commander's door and sheet read this context.
  const page = (
    <ChangeCommanderProvider
      // One provider per deck: a client navigation to another deck must not carry an open sheet
      // or its chosen candidate across, where it would be written against the new deck.
      key={id}
      deckId={id}
      deckName={detail.name}
      pair={detail.partner !== null}
      hasVersion={versions.length > 0}
      addPartner={addPartner}
    >
      {tooled}
    </ChangeCommanderProvider>
  );
  // A new Try it landing (`?tool=`) remounts everything that is this deck's own state, the builder and every
  // deck-local provider around it (an open stand-ins modal, I got it's confirm, Change commander's sheet), so it lands
  // as an arrival from another route does. Keyed per deck too.
  const landed = <LandingKeyed key={id} request={landingRequest}>{page}</LandingKeyed>;
  // The deck's tokens reach the decklist through a context, outermost so no wrap above has to know of them.
  const deckTokens = await tokensRead;
  const deckMaybe = await maybeRead;
  const deckCardTags = await tagsRead;
  const guidedGate = await guidedGateRead;
  // The buy box's figure includes the tokens' prices, which can be older than the cards' (the token ingest
  // refuses on its own floor), so its date is the older of the two.
  const tokenNewest = deckTokens.status === "ok" ? deckTokens.newestPriceAsOf : null;
  const combinedAsOf = tokenNewest && priced?.newestAsOf && tokenNewest < priced.newestAsOf ? tokenNewest : null;
  // Everything the list's frame draws has landed: the rest's reads may take the database now.
  listReady();
  return (
    <DeckTokensProvider
      deckId={id}
      read={deckTokens}
      provenance={combinedAsOf ? provenanceForm(combinedAsOf, new Date()) : null}
      ownProvenance={tokenNewest ? provenanceForm(tokenNewest, new Date()) : null}
    >
      {/* The guided build's line (G6): drawn from its own read, so the cached payload above never carries a run. */}
      {preconUpgradeEnabled(env) && <GuidedRunLine deckId={id} deckName={detail.name} refused={query[GUIDED_REFUSED_PARAM] === GUIDED_REFUSED_VALUE} />}
      {/* The deck tour, from its own uncached read like the guided line: the cached payload never carries it. */}
      <DeckTour due={toursSeen !== null && toursSeen.deck === null} />
      <StoreProvider store={await storeRead} canChange>
        <ZoneProvider zone={await resolveZone()}>
          {/* The Maybeboard's box, outside the deck: only the reader's own deck has one. */}
          <DeckMaybeProvider key={id} deckId={id} cards={deckMaybe}>
            <DeckCardTagsProvider key={id} deckId={id} read={deckCardTags}>
              {/* Guided v2 (addendum-guided-wait G1): a drafted build owns the page while it runs, and shows its result once. */}
              <GuidedGate deckId={id} deckName={detail.name} initial={guidedGate} onSeen={markGuidedSeenAction}>{landed}</GuidedGate>
            </DeckCardTagsProvider>
          </DeckMaybeProvider>
        </ZoneProvider>
      </StoreProvider>
    </DeckTokensProvider>
  );
}
