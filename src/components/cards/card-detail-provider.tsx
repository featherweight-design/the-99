"use client";
// One card-detail modal for the whole builder (#127, #91). Every deck surface — decklist row,
// suggestion, search result, commander thumb — opens through this context, so there is one
// piece of modal state on the page rather than one per row.
//
// The card is fetched on demand because deck surfaces carry only an oracle id; shipping 99
// cards' printings with the page to open one of them is the alternative. "On demand" starts at
// INTENT rather than at the click, on every surface that spreads `useCardIntent` (the shared
// `CardDetailTrigger` and the openers that call `open` themselves): a pointer resting on a trigger
// or keyboard focus arriving prefetches the card, so the click usually finds it already read or
// already reading.
// Two reads, deliberately: a prefetch goes to `GET /api/card-detail`, which queues behind none
// of the reader's actions, and a press goes to the server action, which runs in the page's own
// warm function. See `fetchCard` and `prefetchCard` below.
//
// A PRESS NEVER LEAVES AN ACTION PENDING AFTER THE UI HAS MOVED ON. Measured, not reasoned: an
// earlier build raced the prefetch against the press's own action and showed whichever answered
// first. The prefetch usually won, the modal painted, and the losing action stayed pending — and
// the NEXT server action on the page then ran ~800ms client-side against ~210ms on the server,
// so another card pressed 400ms after closing one took 815ms to open, every run (315ms before).
// With 2.5s between presses the effect vanished. The mechanism inside Next was not pinned down;
// the rule that avoids it is: wait on the prefetch for a bounded time, and if it has not
// answered, send the action and show ONLY the action's answer. A PAGE hedges instead (`hedged`,
// `PAGE_HEDGE_MS`): its second read goes through the same GET route, never the action, so the
// race it runs leaves no action pending either.

import { useKeepInert } from "../../lib/a11y/inert-page";
import { afterDialogsReleased } from "../../lib/a11y/dialog";
import { captureClientError } from "../../lib/sentry/capture-client";
import { SheetLine } from "../social/sheet-line";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { cardMissSlot } from "../ui/card-miss-slot";
import { landOnDeckTokens } from "../decks/deck-tokens-landing";
import { createPortal } from "react-dom";
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
  type ReactNode,
} from "react";
import type { BrowseCard, CardArt, PreferredPrinting } from "../../lib/collection/browse";
import { reopenedCard, type FinishSplit } from "../../lib/collection/edit-reopen";
import { getCardDetail, getComboSheet } from "../../app/card-detail-action";
import { fetchCardDetail } from "../../lib/cards/fetch-card-detail";
import type { FitsViewMemory } from "./fits-view";
import type { CardCombo } from "../../lib/combos/near-combos";
import { keptRead, readAgain } from "../../lib/session/session-reads";
import { feedCopy } from "../../lib/copy/feed";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { DeckPrintingScope } from "./card-modal";
import { ChangeDoorContext, type ChangeDoorRender } from "./change-door-context";
import { ChangeCopyDoor } from "./change-copy-door";
import { setDeckPrinting } from "../../app/decks/printing-actions";
import { setDeckTokenPrinting } from "../../app/decks/token-actions";
import { useDeckTokens } from "../decks/deck-tokens-context";
import { cardCarouselCopy, cardSheetCopy } from "../../lib/copy/card-carousel";
import {
  arrivalOf, focusableOpener, plateFor, preloadWindow, slotOf, useAnnouncer, usePagedReturnFocus, usePagingArrival, usePagingHandlers, usePreloadArt, type PageFrom,
} from "./card-detail-paging";
import {
  CardDetailActionsContext, CardDetailContext, cardDetailCopy, createCardDetailStore, sameSiblings, siblingCards,
  type CardDetailActions, type CardDetailContextValue, type CardDoor, type CommanderBox, type ReceiptLink, type SheetFooter, type Sibling, type SiblingCard, type ViewPrinting,
} from "./card-detail-context";

export {
  cardDetailCopy, CardDetailTrigger, CardSet, INTENT_DELAY_MS, siblingCards, useCardDetail, useCardDetailActions, useCardDetailActionsIfAny, useCardDetailIfAny,
  useCardDetailSelect, useCardDetailSelectIfAny, useCardIntent,
  useCardIntentIfAny, useCardSet, useCardTrigger,
  type CardDoor, type ReceiptLink, type SheetFooter, type SheetFooterLayout, type Sibling, type SiblingCard, type ViewFinish,
  type ViewPrinting,
} from "./card-detail-context";

// The card details modal and the two fits views are loaded on demand rather than with the page. Every
// route mounts this provider and none draws them before a card is pressed, yet bundled here they were
// ~46KB gzipped of every route's startup download (measured on staging, 2026-10-13), sharing a slow
// phone's line with the stylesheet first paint waits on. The modal's chunk is WARMED, so a press does
// not wait on it: at idle once the page has hydrated, on intent (`prefetch`) and on the press itself.
const CardModal = onDemand(() => import("./card-modal").then((m) => m.CardModal));
const FitsView = onDemand(() => import("./fits-view").then((m) => m.FitsView));
const FitsPicker = onDemand(() => import("./fits-picker").then((m) => m.FitsPicker));
// A combo opened from card details' combo block (combos close UI-3), over the card as the picker is.
const CardComboSheet = onDemand(() => import("./card-combo-sheet").then((m) => m.CardComboSheet));

/**
 * A component loaded when first wanted, drawn at once from then on. Until its code has arrived it
 * draws nothing; the provider shows the press as pending meanwhile (`modalReady`). A download that
 * failed is forgotten, so the next `fetch` tries again, and whichever attempt lands tells every
 * mounted reader. A mounted wrapper keeps trying on its own, backing off from 1s to 30s, because a
 * view switched to inside the modal (the fits views) has no press of its own that would retry it.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each wrapper keeps its component's own props below
function onDemand<P extends Record<string, any>>(load: () => Promise<React.ComponentType<P>>) {
  let loaded: React.ComponentType<P> | null = null;
  let pending: Promise<unknown> | null = null;
  const listeners = new Set<() => void>();
  const fetch = () =>
    (pending ??= load().then(
      (c) => {
        loaded = c;
        for (const l of listeners) l();
      },
      () => { pending = null; },
    ));
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => { listeners.delete(l); };
  };
  const isLoaded = () => loaded !== null;
  function OnDemand(props: P) {
    const ready = useSyncExternalStore(subscribe, isLoaded, () => false);
    useEffect(() => {
      if (ready) return;
      let live = true;
      let wait = 1000;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const attempt = () =>
        void fetch().then(() => {
          if (!live || isLoaded()) return;
          timer = setTimeout(attempt, wait);
          wait = Math.min(wait * 2, 30_000);
        });
      attempt();
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }, [ready]);
    const Loaded = ready ? loaded : null;
    return Loaded ? <Loaded {...props} /> : null;
  }
  return Object.assign(OnDemand, { fetch, subscribe, isLoaded });
}

/**
 * Starts the modal's code downloading, with every view the modal can open (the fits view, the
 * fits picker and a combo's sheet, which the feed also opens by itself), and resolves once all have arrived. Warming
 * them together means no press waits on a download of its own. A second call costs nothing.
 * Tests await it after their mocks are in place, so a press draws the modal in the same tick.
 */
export function warmCardModal(): Promise<unknown> {
  warmItalic();
  return Promise.all([CardModal.fetch(), FitsView.fetch(), FitsPicker.fetch(), CardComboSheet.fetch()]);
}

/**
 * The modal draws Plex Sans italic, which no first screen does, so the face is not preloaded
 * (layout.tsx). Asked for here instead, beside the modal's code, so it is in place when the modal
 * first paints rather than swapping in under the reader (on a slow phone it lands ~0.8s after the
 * modal opens otherwise). `plexSans` is the family both Plex Sans faces declare. One download
 * whatever calls this: the browser loads a face once.
 */
function warmItalic() {
  if (typeof document === "undefined" || !document.fonts) return;
  document.fonts.load("italic 400 1em plexSans").catch((e) => captureClientError("cards.font-warm", e));
}

/**
 * Which of the modal's views have arrived, read by the warm test. A module loaded is not the same as
 * its wrapper being ready: the fits view imports the picker's module statically, and the picker's
 * wrapper still draws nothing until its own fetch has run.
 */
export function cardModalViewsReady() {
  return { modal: CardModal.isLoaded(), fitsView: FitsView.isLoaded(), fitsPicker: FitsPicker.isLoaded(), comboSheet: CardComboSheet.isLoaded() };
}

// Edit copies (collection edit R2 §C) is loaded once a card that offers it is up, not with the page: the sheet then
// slides over the card at the press, with no wait for its code in between.
// `onDemand`, not `lazy`: a suspended `lazy` keeps its empty fallback up for React's 300ms throttle even with the code in.
const EditCopiesHost = onDemand(() => import("../collection/edit-copies-host").then((m) => m.EditCopiesHost));

/**
 * How many times a read that raced a write is retaken before it is called a failure.
 * The writes are the reader's own clicks on the art picker, so they stop; the cap only
 * exists so a pathological stream of them cannot keep one click reading forever.
 */
const READ_ATTEMPTS = 3;

/**
 * How long a press waits on its card's prefetch before reading for itself: the warm route's p90,
 * MEASURED rather than chosen, rounded up to the next 10ms. Sixty prefetches of distinct cards on a `pull:staging` deck, 30 at
 * 1300 and 30 at 390, against `next start` with #1067's two-round-trip `loadCardDetail`, timed from
 * the GET's start to its last byte: p50 168ms, p90 177ms, p95 183ms, max 230ms. A prefetch has
 * already been reading for a while by the time the press lands, so a warm route almost always
 * answers inside this; a cold one costs the press at most this much before it reads for itself.
 * Re-measure it when the route's read changes.
 */
export const PREFETCH_WAIT_MS = 180;

/**
 * When a PAGE (Prev, Next, a peek, a swipe) whose read-ahead is still out sends a read of its own BESIDE it, and shows
 * whichever answers first (`hedged`). Not `PREFETCH_WAIT_MS`: that is a local `next start` p90, and on a phone's cell
 * connection the read-ahead for the next card is routinely still out at 180ms. Giving up on it there sent a second,
 * fresh read for the same card from zero, so the swipe held on the card being left for a whole round trip more (Hugh,
 * 2026-12-20: pauses between cards on a deck, fewer on Collection, whose reads carry no deck scope). A fixed cap after
 * which the page gave up (1s, #4043) traded that against a hung read-ahead; the hedge keeps both: the read-ahead is
 * never thrown away, so a nearly-done one still wins, and a cold `GET /api/card-detail` function (see `prefetchCard`) or
 * a hung one costs the page only this wait before its own read is under way (Hugh, 2026-12-21).
 */
export const PAGE_HEDGE_MS = 500;

/**
 * The prefetch's answer if it arrives within `ms` (`PREFETCH_WAIT_MS` for a press, `PAGE_HEDGE_MS` for a page's
 * first wait), else `undefined`. A failed
 * prefetch (`undefined`) is no answer either. The timer is cleared either way.
 */
function withinWait<T>(read: Promise<T | undefined>, ms: number = PREFETCH_WAIT_MS): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expiry = new Promise<undefined>((r) => { timer = setTimeout(() => r(undefined), ms); });
  return Promise.race([read, expiry]).finally(() => clearTimeout(timer));
}

/**
 * A page's read: the read-ahead's answer if it lands within `ms`; else the first answer of the read-ahead and a second
 * read through the same GET route (`route`), raced. The hedge is never the server action, so no action is left pending
 * when the read-ahead wins (the header's rule). A read-ahead that fails (`undefined`) leaves the answer to the route
 * read. If the route read fails, the action reads (`action`) and ITS answer is the one shown, alone. Undefined only
 * when the page has been left (`alive`), and then nothing more is sent.
 */
async function hedged<T>(
  ahead: Promise<T | undefined>, route: () => Promise<T>, action: () => Promise<T>, alive: () => boolean,
  ms: number = PAGE_HEDGE_MS,
): Promise<T | undefined> {
  const early = await withinWait(ahead, ms);
  if (early !== undefined) return early;
  if (!alive()) return undefined;
  const mine = route();
  try {
    return await Promise.race([ahead.then((answer) => (answer === undefined ? mine : answer)), mine]);
  } catch (e) {
    captureClientError("cards.detail-read.hedge", e);
    if (!alive()) return undefined;
    return action();
  }
}

/**
 * Ask for a card's modal art now, alongside the details read, rather than once that read has named
 * the printing. A detached Image, as the hover preview's preload (#969): no DOM node, nothing drawn,
 * and the bytes land in the HTTP cache the modal's background then reads. Called by `open` for an
 * `art` hint on a cache miss.
 */
function preloadCardArt(imageUri: string) {
  new window.Image().src = imageUri;
}

/** Stable, so the context value's identity does not change every render. */
const EMPTY_IDS: ReadonlySet<string> = new Set();

/** The Change door on card details (Move a copy, #2980): module-level so its identity never changes a render. */
const renderChangeDoor: ChangeDoorRender = (card) => (
  <ChangeCopyDoor key={card.oracleId} oracleId={card.oracleId} cardName={card.name} owned={card.owned} />
);

type DeckPicks = Readonly<Record<string, PreferredPrinting>> | null;

/**
 * The deck's pick for one card, or null. On the deck page (`deckId` set) only a card the deck holds
 * NOW has one: the picks are the server's snapshot, and a card just removed keeps its entry there
 * until the next read. Off the deck page every pick in the map is the deck's (deck printings, E9).
 */
function deckPickFor(
  picks: DeckPicks,
  deckId: string | null,
  held: ReadonlySet<string> | undefined,
  oracleId: string,
): PreferredPrinting | null {
  if (picks === null) return null;
  if (deckId !== null && !(held ?? EMPTY_IDS).has(oracleId)) return null;
  return picks[oracleId] ?? null;
}
const NOOP = () => {};
import { STACK_DROP_MS } from "./card-modal-shared";
import { cardDragLive, onCardDragFree } from "./card-sheet-gesture";
import { useCollectionEditScope } from "./collection-edit-scope";
export { STACK_DROP_MS };

type EditCardRef = { oracleId: string; name: string; imageUri: string | null; printingId?: string; kind?: "token" };
type OpenAt = {
  oracleId: string;
  printing: ViewPrinting;
} | null;
/** What an open asks `load` for, kept so its Try again asks for the same card at the same printing. */
type OpenRead = (oracleId: string, list?: readonly Sibling[], at?: ViewPrinting | null, arrival?: { door: boolean; combo?: boolean }) => void;

/** A card lifted out of the live slot by a sheet opened over it, with what it needs to come back. */
/** `opener`: the control the held card was opened from, handed back when the sheet over it goes. */
/** A card a combo partner was opened FROM, put back when the partner closes. */
const EMPTY_MEMORY: FitsViewMemory = { acts: {} };
/** Find a deck's view leaving, as `anim-view-out` runs it. */
const VIEW_LEAVE_MS = 160;
type TrailEntry = { card: BrowseCard; siblings: SiblingCard[]; openAt: OpenAt; door: boolean; label?: string };
/** A card lifted under a sheet, with its own partner trail for when it comes back. */
type Held = TrailEntry & { opener: HTMLElement | null; trail: TrailEntry[]; /** Its list position when lifted (`slot`). */ at: number };

export function CardDetailProvider({
  children,
  fetchCard: fetchCardProp,
  prefetchCard: prefetchCardProp,
  onArtChange,
  deckId = null,
  deckName = null,
  onWishlistWrite,
  deckPage = false,
  browsePrintings = false,
  deckOracleIds,
  comboDeckOracleIds,
  comboCommanderOracleIds,
  deckPrintingPicks = null,
  viewPrintings = null,
  collectionEdit,
  onDismiss,
}: {
  children: ReactNode;
  /**
   * The read a PRESS makes. Production is the server action, which runs in the page's own
   * function: warm, because the page just rendered there. Injected for tests.
   */
  fetchCard?: (
    oracleId: string,
    deckOracleIds?: readonly string[],
    commanderOracleIds?: readonly string[],
  ) => Promise<BrowseCard | null>;
  /**
   * The read a PREFETCH makes. Production is `GET /api/card-detail`, which is an ordinary request
   * and so never queues ahead of the reader's own actions — Next runs a page's actions one at a
   * time, and a guess must not sit in front of a press. It may run in a function the page never
   * warmed, which is why a press does not rely on it (see `load`). Injected for tests. A test that
   * injects only `fetchCard` gets NO prefetch, so the reads it counts are the presses' alone.
   */
  prefetchCard?: (
    oracleId: string,
    deckOracleIds?: readonly string[],
    commanderOracleIds?: readonly string[],
  ) => Promise<BrowseCard | null>;
  /** See `CardDetailContextValue.deckId`. Set by the deck page alone. */
  deckId?: string | null;
  /** The deck page or its `/changes`: the modal's availability line keeps a bare `short` there. */
  deckPage?: boolean;
  /** Card search's provider: card details offer an unowned card's catalog printings under the Set field, each a preview (#3002). */
  browsePrintings?: boolean;
  /** That deck's name, which the control's label and its marked sentence both
   *  spend — a sheet paged through with Prev/Next is easy to lose your place in. */
  deckName?: string | null;
  /** See `CardDetailContextValue.deckOracleIds`. */
  deckOracleIds?: ReadonlySet<string>;
  /** A write made from the details' Wishlist section landed: the list that owns this provider (the Wishlist tab) refreshes. */
  onWishlistWrite?: () => void;
  /**
   * Deck printings: the deck's held picks by oracle id (`DeckDetail.printingPicks`). With a
   * `deckId`, a card the deck holds opens with the picker in deck scope, picking for this deck.
   * Without one (the review screen, the update diff), a picked card opens on the deck's printing
   * and offers no pick. Null (no deck in context) keeps the collection-scoped picker everywhere.
   */
  deckPrintingPicks?: Readonly<Record<string, PreferredPrinting>> | null;
  /**
   * A list whose every card stands for one printing (a precon's): each open of a listed card, by a
   * press or by paging, views that printing (`atPrinting`'s view, never a pick), whether or not the
   * reader holds it. A finish-only entry (the deck page's unowned foil pins) names no printing: it sets
   * the finish and leaves the printing to the opener or the deck's pick. A card absent from the map opens as it would anywhere.
   */
  viewPrintings?: Readonly<Record<string, ViewPrinting>> | null;
  /**
   * The deck's OWN cards, for the combo block's `in this deck` state.
   *
   * Separate from `deckOracleIds` above, which is the PROXY-ELIGIBLE set — a different
   * question with a different answer, and passing one where the other belongs would have the
   * block calling a card in-deck because it happens to be proxyable.
   */
  comboDeckOracleIds?: readonly string[];
  /**
   * That deck's commanders, apart from `comboDeckOracleIds` (which lists them too): the near-combos
   * read (`loadCardCombos`, combos close UI-3) holds a command-zone-only piece only as a commander
   * and reads the deck's colors from them. Passed by the deck page with `comboDeckOracleIds`.
   */
  comboCommanderOracleIds?: readonly string[];
  /**
   * Collection edit R2 §C: the receipt draws `Add to collection` / `Edit copies`, and pressing it closes the modal
   * and opens the Add cards sheet in edit mode for the card. Absent, it follows the shell (add a card from anywhere,
   * READINESS O3): on for every provider inside the signed-in shell (`CollectionEditScope`), off outside it, so a
   * public page draws no link. `false` turns it off inside the shell; `true` turns it on outside it (a test).
   */
  collectionEdit?: boolean;
  /**
   * The READER closed the card: the ✕ or the pill, Escape, hardware Back, the backdrop or the swipe (`dismiss`),
   * after the close and never for a step back along the partner trail. Every other close is not one: Find a deck,
   * removing the last copy in Edit copies, a token jump or a navigation call `close`. Card search reopens itself from it (plan
   * `2026-10-16-card-search.md`, resolution 2).
   */
  onDismiss?: () => void;
  /**
   * Fired when a printing pick is ATTEMPTED, and again when it settles — including when
   * the write was refused and the modal has rolled its own state back. It is a nudge that
   * ownership may have moved, never a statement that it did.
   *
   * Treat it that way. A consumer that took the first call as committed state would show a
   * pick the server never accepted; the set grid re-reads its own fingerprint and compares,
   * so an extra call costs one small query and a wrong one changes nothing.
   *
   * It exists because a surface whose data depends on WHICH printing is owned cannot see
   * the write otherwise: `revalidatePath` does not refresh a mounted client route, and a
   * reader who closes the modal before the action returns leaves nothing else to notice.
   *
   * `art` is what the card should draw now, resolved through the same tiers the server
   * uses — so a list can patch its own copy of that one card instead of refetching. Null
   * when the card names no printing; a caller wanting only the nudge ignores it.
   */
  onArtChange?: (oracleId: string, art: CardArt | null) => void;
}) {
  const fetchCard = fetchCardProp ?? getCardDetail;
  const inShell = useCollectionEditScope();
  const editOn = collectionEdit ?? inShell;
  const prefetchCard = prefetchCardProp ?? (fetchCardProp ? null : fetchCardDetail);
  // The modal's code is fetched once the page has loaded (its `load` event: the document's own
  // scripts, styles, fonts and images are in) and then gone idle, so the first press finds it already
  // here and the download never competes with what the page needs to draw. Safari has no
  // `requestIdleCallback`, so there the load event alone decides.
  useEffect(() => {
    let idle: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const warm = () => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(() => void warmCardModal(), { timeout: 4000 });
      else timer = setTimeout(() => void warmCardModal(), 0);
    };
    if (document.readyState === "complete") warm();
    else window.addEventListener("load", warm, { once: true });
    return () => {
      window.removeEventListener("load", warm);
      if (idle !== null) window.cancelIdleCallback(idle);
      if (timer !== null) clearTimeout(timer);
    };
  }, []);
  const [card, setCard] = useState<BrowseCard | null>(null);
  // Whether the modal's code has arrived. A press that lands first stays PENDING, on its trigger and in
  // the live region below, until it has, rather than reading as a press that did nothing. Every press
  // fetches it (`open`), so a press after a failed download is the retry.
  const modalReady = useSyncExternalStore(CardModal.subscribe, CardModal.isLoaded, () => false);
  // The list Prev/Next pages, in the one shape the provider holds (`siblingCards`). `siblingIds` is
  // what every paging test reads; the cards beside it carry whatever art an opener passed.
  const [siblings, setSiblingList] = useState<SiblingCard[]>([]);
  const siblingIds = useMemo(() => siblings.map((s) => s.oracleId), [siblings]);
  // An unchanged list keeps the array it has, so a surface re-filing its list on each page re-renders nothing.
  const setSiblings = useCallback((list: readonly Sibling[]) => {
    const next = siblingCards(list);
    setSiblingList((prev) => (sameSiblings(prev, next) ? prev : next));
  }, []);
  // WHERE in the list the card stands, not only which card: a list of printings (a set page's cells) can name one oracle
  // twice, and an index found by id lands on the first of them (#291's showcase Squee paged as #146's). `askedSlot` is the
  // position the latest read asked for, committed to `slot` when that card arrives (`show`); `pendingSlot` is the one a
  // read still out is for. -1, or a position that no longer holds the card, falls back to the card's first position.
  const [slot, setSlot] = useState(-1);
  const [pendingSlot, setPendingSlot] = useState(-1);
  const askedSlot = useRef<{ oracleId: string; at: number } | null>(null);
  const slotRef = useRef(-1);
  // Opened from a Shopping row: the swap tools' door draws (audit F17).
  const [door, setDoor] = useState(false);
  // The card a combo open (`opts.combo`) was for, so only that card starts with its combo block open: another card
  // (a page, a partner) never matches, and a close clears it.
  const [comboFor, setComboFor] = useState<string | null>(null);
  // A combo open that names its variant (`opts.comboVariantId`): the sheet for it opens over the card on arrival (`openComboFor`).
  const comboVariantRef = useRef<{ oracleId: string; variantId: string } | null>(null);
  // Bumped by each such open, so the effect runs even when the card is already the one shown (a cache hit hands back the same object).
  const [comboVariantTick, setComboVariantTick] = useState(0);
  const [held, setHeld] = useState<Held | null>(null);
  // THE WAY BACK FROM A COMBO PARTNER: each card a partner was opened from, oldest first. The
  // partner draws as stacked, `← {that card}` at both widths, and every way out of it (the pill,
  // Escape, hardware Back, the backdrop) puts that card back rather than closing them all. A ref
  // beside the state, because `dismiss` must read it in the press that pops it.
  const [trail, setTrail] = useState<TrailEntry[]>([]);
  const trailRef = useRef<TrailEntry[]>([]);
  // A partner asked for and not yet arrived. Its origin joins the trail only when the partner lands
  // (`show`): a read that fails leaves the original on screen, which must not then name itself as
  // its own way back, and two presses before the first read lands push the original once.
  const pendingPartner = useRef<{ from: TrailEntry; to: string } | null>(null);
  // FIND A DECK'S VIEW (handoff R2, following swap tools, on the card as `fitsRead`): the door
  // opens the view inside this card's own dialog rather than stacking the picker. Keyed on the card,
  // so a card opened from the view (a partner, with the way back) leaves it standing for the return.
  const [fitsViewFor, setFitsViewFor] = useState<string | null>(null);
  // An open that asked to land on Find a deck (tool discovery call 1, `opts.view`): the card it is for. Spent
  // when a card arrives (`show`), which opens the view only if that card is the one asked for and its own
  // payload opens the door (Commander-legal, a deck, the read): otherwise the card lands on its details.
  const viewOnArrival = useRef<string | null>(null);
  // The card the live one is a partner of, which its way back names. The trail is the LIVE slot's:
  // a card lifted under a sheet takes its own into `Held`, so a card over that sheet starts clean.
  const partnerOf = trail.at(-1)?.card ?? null;
  // The printing the caller asked to open at, carrying the oracle id it belongs to.
  //
  // NOTHING here moves when a card is merely asked for — only when one arrives. That is the
  // single rule, and it is what all three of this state's defects had in common: a printing
  // set at click time dressed the card still painted behind the read in the printing of the
  // one just clicked; a printing cleared at click time stripped the art off a card that
  // `load` then deliberately left standing when the read failed; and a printing kept by id
  // alone came back to life when the reader paged away and back.
  //
  // So `open` records a PENDING printing and `show` commits it, at the one moment the card
  // it describes is on screen. The id it carries is what lets `show` tell "this arrival is
  // the one that was asked for" from "this arrival is something else, so let the old one
  // go".
  const [openAt, setOpenAt] = useState<OpenAt>(null);
  // Read by `load`, which is memoized for every surface holding `open`: a ref, so a new map does
  // not rebuild it.
  const viewPrintingsRef = useRef(viewPrintings);
  useEffect(() => { viewPrintingsRef.current = viewPrintings; }, [viewPrintings]);
  /**
   * The printing an `open` asked for, before the card it describes has arrived. A ref, not
   * state: nothing renders from it, and `show` is memoised on nothing so it must read the
   * current value rather than one closed over at mount.
   */
  const pendingAt = useRef<{
    oracleId: string;
    printing: ViewPrinting | null;
  } | null>(null);
  const [pendingOracleId, setPendingOracleId] = useState<string | null>(null);
  const shownPending = pendingOracleId ?? (card !== null && !modalReady ? card.oracleId : null);
  // One entry per sheet underneath, in the order they registered. A token rather than the label
  // identifies an entry, since two sheets may carry the same label.
  const [sheets, setSheets] = useState<
    { token: object; label: string | undefined; footer?: SheetFooter; kind?: string }[]
  >([]);
  const sheetsBelow = sheets.length;
  const backLabel = sheets.at(-1)?.label;
  // The short kind the sheet underneath goes by (`combo`, `findings`): the visible words of the pill read
  // `Back to {kind}`, and `backLabel` (the sheet's own name) stays on the aria-label.
  const backKind = sheets.at(-1)?.kind;
  const sheetFooter = sheets.at(-1)?.footer;
  // THE RISE AND THE DROP (stacked sheets R1, motion). A card a sheet opens rises over it once, on
  // arrival: paging inside it, or the held card coming back under a closing sheet, does not re-run
  // it. Adjusted during render, so the first frame already carries it.
  const arrivalId = card?.oracleId ?? null;
  const [arrival, setArrival] = useState<{ id: string | null; rise: boolean }>({ id: null, rise: false });
  if (arrival.id !== arrivalId) {
    setArrival({ id: arrivalId, rise: arrival.id === null && arrivalId !== null && sheetsBelow > 0 });
  }
  // Closing it on the phone drops it for `STACK_DROP_MS` first, with the sheet already fading back
  // in under it (`revealing`), though still covered for assistive technology; see `dismiss`.
  const [leaving, setLeaving] = useState(false);
  const leavingTimer = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);
  // An open from the page that brought no card: nothing is on screen to hold a line, so the page's toast says it (W4),
  // with Try again for the same open, its landing view (`fits`) included. One from inside a window says it in that window
  // (W1), in its `slot` (ui/card-miss-slot.tsx). A page that fails leaves its card up and a window that draws no slot
  // would hold the toast behind it, inert: both are only announced, as before.
  const [missed, setMissed] = useState<{ id: number; open: Parameters<OpenRead>; fits: boolean; slot: HTMLElement | null } | null>(null);
  // Bumped whenever a read settles (succeeds, fails, or finds nothing), so the read-ahead effect
  // retries after a cache-hit reopen's correction read — `card` itself only changes again there
  // when the correction brings back a new object; a failed or missing correction leaves `card`
  // exactly as `show(hit)` set it, so nothing else would re-run the effect at all.
  const [settleTick, setSettleTick] = useState(0);
  // Which control paged the carousel, the band's offset and progress at a swipe's release, and the face the card being left
  // showed: see `usePagingArrival`.
  const { enterFrom, enterOffset, enterProgress, enterLeftFace, setEnterFrom, setEnterOffset, setEnterProgress, setEnterLeftFace } =
    usePagingArrival();
  // The phone sheet's min snap, carried from card to card while the reader pages (Hugh, 2026-10-13:
  // paging still works there). A fresh open and a close drop it: every open starts at the teaser.
  const [minimized, setMinimized] = useState(false);
  // The oracle id the IN-FLIGHT paging read is for, set and cleared by `load` itself (its
  // `page` argument) rather than by the handler that calls it. Two reasons it lives there and
  // not beside `setEnterFrom` in the handler: `load` resolves asynchronously, so the render
  // that first carries a fresh `enterFrom` usually still shows the OLD card — without a target
  // to compare against, the arrival effect below would fire on that stale render and announce
  // the card being left. And a second, unrelated read landing on the very id a page was headed
  // to (a combo partner adjacent in the decklist, say) must not inherit that page's intent:
  // since every `load` call declares its own `page` (or none), the LATEST call standing is
  // always the one this value reflects, never a stale one left behind by an earlier call that
  // lost the race.
  const enterTargetId = useRef<string | null>(null);
  // The carousel's own live-region text and its one setter: see `useAnnouncer`.
  const { announcement: pagingAnnouncement, announce } = useAnnouncer();
  // Joined and re-split rather than held as an array, so the callback's dependency is a
  // STRING and cannot churn on identity alone. The deck page happens to memoise its list
  // today, so this buys nothing from that caller — it is a guard on every future one, and
  // on a caller passing a literal, which would otherwise rebuild the fetch and evict the
  // open card on renders that changed nothing.
  const comboScopeKey = (comboDeckOracleIds ?? []).join(",");
  // The commanders ride the SAME identity: a new commander is a new question, so `comboScope` is
  // rebuilt when either moves, and every `scope === comboScope` test below covers both.
  const comboCommanderKey = (comboCommanderOracleIds ?? []).join(",");
  const comboScope = useMemo(
    () => (comboScopeKey ? comboScopeKey.split(",") : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the commanders' key is a deliberate extra dependency (above)
    [comboScopeKey, comboCommanderKey],
  );
  const comboCommanders = useMemo(
    () => (comboCommanderKey ? comboCommanderKey.split(",") : undefined),
    [comboCommanderKey],
  );
  // The scope current NOW, for a prefetch landing after the deck changed under it.
  const comboScopeRef = useRef(comboScope);
  useEffect(() => { comboScopeRef.current = comboScope; }, [comboScope]);
  // Clicks can overlap — a slow first fetch must not land on top of the card the user
  // actually asked for second.
  const latest = useRef(0);
  // Cards already fetched this visit, so reopening one paints with no wait. A ref
  // rather than state because it is read in the click handler and never during render.
  //
  // A cached card is shown and then checked, never shown and trusted: a card carries
  // its availability, and the deck builder keeps this provider mounted while adding
  // and removing cards changes exactly that. Those mutations revalidate on the server
  // and send no signal a client cache could listen for, so the only honest way to hold
  // a card across them is to re-ask and correct what is already on screen.
  const cache = useRef(new Map<string, BrowseCard>());
  // WHAT THE MODAL WILL DRAW, for every card the provider has read: the same `resolvedPrinting` the
  // modal draws its art from, so the copy the reader owns or picked. A neighbor plate draws this
  // over whatever art its opener passed, which is often the oracle-level printing (a different
  // frame: the art visibly jumped when the card opened) or nothing at all (a blank plate). The read
  // ahead fills both neighbors as soon as a card arrives.
  //
  // NULL IS AN ANSWER: a read whose printing has no image draws the modal's gradient, so its plate
  // draws none either, whatever its opener passed. An absent entry is a card not read yet, and only
  // that falls back to the opener. Evicting a card drops its entry with the cache's, so a pick in
  // flight never leaves the plate on the printing it replaced.
  //
  // The NAME travels with the art: a renamed owned printing (a Secret Lair card) is titled in the
  // modal with the name printed on it, so its plate's caption and label read that too, even where
  // the opener already passed the same picture under the oracle name.
  //
  // The read card is kept, not its art: the plate is derived at render, under the deck's picks and
  // holdings as they stand then, so a card removed from the deck after its read draws the
  // Collection's printing, as its modal does (deck printings).
  const [readArt, setReadArt] = useState<ReadonlyMap<string, BrowseCard>>(() => new Map());
  const file = useCallback((oracleId: string, next: BrowseCard) => {
    cache.current.set(oracleId, next);
    setReadArt((m) => (m.get(oracleId) === next ? m : new Map(m).set(oracleId, next)));
  }, []);
  // How many times each card has been evicted. A read that started before an eviction
  // answers with what the write it raced has not replaced yet, so the count taken when
  // the read starts is compared against the count when it lands: a read from the wrong
  // side of a write is dropped rather than filed as the current answer.
  const evictions = useRef(new Map<string, number>());
  // How many reads a press has settled for each card, whatever they answered: a card, or none.
  // A prefetch notes the count when it starts and is neither filed nor joined once it has moved,
  // because a press answered meanwhile, and that answer (a missing card included) is newer.
  const answers = useRef(new Map<string, number>());
  // The card the reader has asked for, for `evict` to compare against without being rebuilt
  // every time that changes — it is handed to every trigger through the context. Written
  // through `load` and `show` rather than read off `card`, both because a ref must not be
  // written during render and because `card` lags: it is the card on screen, and a reader
  // who has paged on to an uncached card is waiting on one that is not there yet. A write
  // settling on the card they left would otherwise re-read it and abandon the read they are
  // actually waiting for.
  const openRef = useRef<string | null>(null);
  // The card a read is in flight for, or null when none is. A write landing on a card that
  // is already being read needs no read of its own: the read in flight sees the eviction
  // and takes itself again. Starting a second one would abandon the first and reset its
  // attempt count, so a steady stream of writes could keep one click reading forever —
  // exactly what the cap above exists to prevent.
  const inFlight = useRef<string | null>(null);
  // A card that arrived while a finger was on the details, painted at the lift (`cardDragLive`): painting it then
  // would remount the details mid-drag and lose the swipe. Its read's pending state stands until then, so a swipe
  // made in the meantime pages on from it. At the lift it paints only if no newer read has started since (`latest`).
  const parked = useRef<{ request: number; paint: () => void } | null>(null);
  // The card actually on screen, which is not always the one that was asked for: a read the
  // reader is waiting on leaves the card they came from painted until it answers. Every
  // decision about whether there is something to fall back to reads this rather than the
  // cache, because an eviction's own re-read has deleted its entry and is still looking at
  // the card it is re-reading.
  const shownRef = useRef<string | null>(null);
  // WHERE FOCUS GOES BACK when the card closes: the trigger that opened it, while it is still in
  // the document (stacked sheets R1, engineering 3: "on back, focus goes to the opener inside the
  // sheet"). A getter, so an opener that has since left the page reads null and the dialog falls
  // back to the element it captured.
  //
  // Only on a real CLOSE (`show(null)` has cleared `shownRef`). A page remounts the keyed modal too,
  // and its cleanup reads this: there the arriving card places focus itself (the control that
  // paged), so the getter hands back a DETACHED element whose `focus()` does nothing. Falling back to
  // the capture instead would jump focus out to the first card's opener and back on every page.
  const openerRef = useRef<HTMLElement | null>(null);
  // A card a write landed on while a read for a different one was in flight. The modal the
  // reader wrote in is the one still painted behind that read, and re-reading it there would
  // abandon the read they are waiting for — so the re-read is owed rather than taken, and
  // paid once the read in flight is done and that card turns out to still be the one shown.
  const owed = useRef<string | null>(null);
  // The one prefetch in flight, or null. `load` takes its answer rather than asking again when
  // it is for the same card and the same deck scope, and nothing evicted the card since it
  // started. Resolves `undefined` when the read failed, so a load that joined it asks for
  // itself instead of inheriting a failure nobody pressed for.
  const prefetching = useRef<{
    oracleId: string;
    scope: readonly string[] | undefined;
    evictedAt: number;
    answeredAt: number;
    read: Promise<BrowseCard | null | undefined>;
  } | null>(null);
  const show = useCallback((next: BrowseCard | null) => {
    openRef.current = next?.oracleId ?? null;
    shownRef.current = openRef.current;
    // A combo open is spent on its card: a DIFFERENT card landing (a page, a partner) consumes it, so paging away and
    // back does not reopen the block. A same-card refresh keeps it.
    setComboFor((prev) => (prev === next?.oracleId ? prev : null));
    // The opened-at printing dies when a DIFFERENT card actually lands, not when one is
    // asked for. Clearing it at the paging callback instead would strip the art off the
    // card still on screen the moment Prev was pressed — and `load` deliberately leaves
    // that card standing when the read fails, so a failed page left the wrong art behind.
    // Here it survives the whole transition and is invalidated by the transition
    // completing, which is also what stops paging back from resurrecting it.
    // The card that just arrived is the one a pending open was for: its printing commits
    // now, which is the first moment it has a card to describe. Read and cleared here
    // rather than inside the updater, which must stay pure.
    // A partner landing puts the card it was asked from on the trail; anything else landing drops
    // the ask.
    const viewFor = viewOnArrival.current;
    if (viewFor !== null && next) {
      viewOnArrival.current = null;
      if (viewFor === next.oracleId && next.commanderLegal && next.hasDecks && next.fitsRead) setFitsViewFor(next.oracleId);
    }
    const partner = pendingPartner.current;
    if (partner && next) pendingPartner.current = null;
    if (partner && next && next.oracleId === partner.to) {
      const trailNext = [...trailRef.current, partner.from];
      trailRef.current = trailNext;
      setTrail(trailNext);
    } else if (next && trailRef.current.at(-1)?.card.oracleId === next.oracleId) {
      // Reached the origin some other way, by paging a list that holds both (#1271): the step back
      // is spent, or the card would name itself as its own way back.
      const trailNext = trailRef.current.slice(0, -1);
      trailRef.current = trailNext;
      setTrail(trailNext);
    }
    const asked = askedSlot.current;
    if (next && asked && asked.oracleId === next.oracleId) {
      slotRef.current = asked.at;
      setSlot(asked.at);
    }
    const pending = pendingAt.current;
    if (pending && pending.oracleId === next?.oracleId) {
      pendingAt.current = null;
      setOpenAt(
        pending.printing ? { oracleId: pending.oracleId, printing: pending.printing } : null,
      );
    } else {
      // Anything else arriving means whatever was committed belongs to a card that is no
      // longer on screen. A re-read of the SAME card keeps it, which is what lets an art
      // pick land without taking the reader off the printing they are looking at.
      setOpenAt((prev) => (prev && prev.oracleId !== next?.oracleId ? null : prev));
    }
    setCard(next);
  }, []);

  // `load` pays the debt above by calling itself, which it cannot do by name without giving
  // up its own memoization — every surface holds `open` through the context, so rebuilding
  // it on each render would re-render all of them.
  const loadRef = useRef<(oracleId: string, list?: readonly Sibling[]) => Promise<void>>(async () => {});
  const load = useCallback(
    async (
      oracleId: string,
      list?: readonly Sibling[],
      at?: ViewPrinting | null,
      // Where the card was reached from, when that moves the door: a combo partner is reached from
      // the combo block and never draws the Shopping door, while paging keeps it. Applied when the
      // card ARRIVES, so a read that fails leaves the card on screen, door and all, as it was.
      arrival?: { door: boolean; combo?: boolean },
      // Which carousel control asked for this read (H23 PR 2), or undefined for every other way a
      // card is reached — a combo partner, a re-open, a plain open. Set HERE, inside the one place
      // every read funnels through, rather than by the caller setting `enterFrom` and then calling
      // `load` as two separate steps: a caller that does both can be outraced by a SECOND, unrelated
      // read landing on the very id the first one was paging to (a combo partner adjacent in the
      // decklist, say) — that second read's arrival would otherwise still carry the first read's
      // stale paging intent, since nothing had cleared it. Every call to `load` now declares its own
      // intent (or declares none), so the latest call standing is always the one the arrival effect
      // believes.
      page?: PageFrom,
      // The band's offset at a swipe's release, and how far it had carried the swap; see `usePagingArrival` (card-detail-paging.ts).
      offset?: number,
      progress?: number,
      leftFace?: string | null,
      // The list position this read is for (a page's `to`); see `slot`. An open with a list finds it from the printing it
      // opens at, and a read of the card on screen keeps the position it has.
      at_?: number,
    ) => {
      const request = ++latest.current;
      // Only an `open` (which always passes an arrival) may leave a combo variant armed: a page, a partner or a re-read never inherits one.
      if (!arrival) comboVariantRef.current = null;
      enterTargetId.current = page ? oracleId : null;
      const entered = arrivalOf(page, offset, progress, leftFace);
      setEnterFrom(entered.from);
      setEnterOffset(entered.offset);
      setEnterProgress(entered.progress);
      setEnterLeftFace(entered.leftFace);
      // EVERY read decides the pending printing, including the reads that have none: paging,
      // a re-read and an owed re-read all pass nothing, which clears whatever an earlier
      // open left behind. That is what binds the value to a read rather than to an oracle
      // id — held by id, an open whose read failed would sit waiting and commit its cell's
      // printing the next time the reader paged onto that card, a page that supplied no
      // printing at all. One place owns this value's whole life, which is why there is no
      // second guard on the way out.
      // `undefined` and `null` are different asks. `undefined` is not an open at all —
      // paging, a re-read, an owed re-read — and clears whatever an earlier open left. A
      // `null` IS an open, for a card with no printing in particular, and has to be able to
      // clear a printing on the card already shown: without the distinction, reopening the
      // current card plainly left it wearing the cell it was opened at last time.
      // A listed card views its printing on every open, paging included (`viewPrintings`).
      const viewed = viewPrintingsRef.current?.[oracleId];
      // A finish-only entry (an unowned foil pin on the deck page) adds its finish to the caller's own printing and
      // never replaces it; a printing-naming entry (a precon's) is the view, as before.
      const shownAt = viewed && viewed.setCode === undefined && at && at.setCode !== undefined ? { ...at, finish: viewed.finish } : viewed ?? at;
      pendingAt.current = shownAt === undefined ? null : { oracleId, printing: shownAt };
      openRef.current = oracleId;
      inFlight.current = oracleId;
      if (list !== undefined) setSiblings(list);
      const position = at_ ?? (list !== undefined ? slotOf(siblingCards(list), oracleId, at) : oracleId === shownRef.current ? slotRef.current : -1);
      askedSlot.current = { oracleId, at: position };
      setPendingSlot(position);
      // A hit lands in the same pass as the click, so no pending state is ever set and
      // the trigger never flashes a busy affordance for a wait that does not happen.
      const hit = cache.current.get(oracleId);
      // Whether this read has anything on screen behind it. A hit paints one; an eviction's
      // re-read has no entry left but is looking at the card it re-reads. Either way the
      // read is a correction rather than a wait, so it announces nothing and a failure
      // leaves what is painted alone instead of emptying the modal under the reader.
      const standing = hit !== undefined || shownRef.current === oracleId;
      // The read is over and painted nothing, so the card the reader is looking at is the
      // open one again. Without this the modal left standing is one no write can reach: an
      // art pick made in it would evict a card `evict` no longer believes is open, and the
      // pick would sit there uncorrected.
      const giveUp = () => {
        openRef.current = shownRef.current;
        // An ask to land on Find a deck dies with the read it was for: it must not wait for this card to arrive by
        // some later path that never asked for the view.
        if (viewOnArrival.current === oracleId) viewOnArrival.current = null;
      };
      const miss = () => {
        setFailed(true);
        if (shownRef.current !== null) return;
        const slot = cardMissSlot(openerRef.current);
        if (!slot && document.querySelector('[aria-modal="true"]')) return;
        // Read here, before `giveUp` drops the ask to land on Find a deck.
        const fits = viewOnArrival.current === oracleId;
        setMissed((m) => ({ id: (m?.id ?? 0) + 1, open: [oracleId, list, at, arrival], fits, slot }));
      };
      setFailed(false);
      setMissed(null);
      if (hit) {
        const paint = () => {
          if (arrival) { setDoor(arrival.door); setComboFor(arrival.combo ? oracleId : null); }
          show(hit);
        };
        // A filed card asked for under a live drag waits for the lift like an arrival does (below), pending meanwhile.
        if (cardDragLive() && shownRef.current !== null && shownRef.current !== oracleId) {
          parked.current = { request, paint };
          setPendingOracleId(oracleId);
        } else {
          parked.current = null;
          setPendingOracleId(null);
          paint();
        }
      } else if (!standing) {
        setPendingOracleId(oracleId);
      }
      try {
        // A read an eviction overtook is from the wrong side of the write that caused it,
        // so it is neither filed nor painted — it is taken again, now that the write has
        // landed. Retried rather than abandoned because a card opened from a miss has
        // nothing on screen to fall back to, and abandoning the read there would leave
        // the click looking like it did nothing at all.
        let next: BrowseCard | null = null;
        let raced = true;
        for (let attempt = 0; attempt < READ_ATTEMPTS && raced; attempt++) {
          const evictedAtStart = evictions.current.get(oracleId) ?? 0;
          // THE DECK'S CARDS TRAVEL WITH THE READ, so the combo block can say `in this deck`
          // and render its scope line. `deckOracleIds` is set by the deck page alone; every
          // other route sends nothing and the block draws the two states that have a referent,
          // which is the `/collection` face the design specifies.
          // A prefetch already reading this card, from this side of every write, is WAITED ON for
          // up to `PREFETCH_WAIT_MS` rather than raced (a page hedges instead: `PAGE_HEDGE_MS`, `hedged`). If it answers, no action is sent at all. If
          // it does not (a cold route, or a failure), the press reads for itself through the
          // action, and that answer is the one shown: the prefetch may still fill the cache, but it
          // never paints while the press's action is pending. See the header for why that rule.
          // Never after a press has settled this card since the prefetch started: that answer is
          // newer than anything the prefetch can bring back.
          const ahead = prefetching.current;
          const own = () => (comboCommanders ? fetchCard(oracleId, comboScope, comboCommanders) : fetchCard(oracleId, comboScope));
          const joinable =
            attempt === 0 && ahead && ahead.oracleId === oracleId && ahead.scope === comboScope &&
            ahead.evictedAt === evictedAtStart &&
            ahead.answeredAt === (answers.current.get(oracleId) ?? 0);
          // A page HEDGES (`PAGE_HEDGE_MS`): past the wait it reads again through the read-ahead's own GET route beside
          // it, which is not thrown away, and takes the first answer; only if that route read fails does the action
          // read, and then its answer alone is shown. Both reads started on this side of every write (`evictedAt`).
          if (joinable && page && prefetchCard) {
            const route = () => (comboCommanders ? prefetchCard(oracleId, comboScope, comboCommanders) : prefetchCard(oracleId, comboScope));
            const answer = await hedged(ahead.read, route, own, () => latest.current === request);
            if (answer === undefined || latest.current !== request) return;
            next = answer;
          } else {
            const joined = joinable ? await withinWait(ahead.read, PREFETCH_WAIT_MS) : undefined;
            if (latest.current !== request) return;
            next = joined !== undefined ? joined : await own();
          }
          if (latest.current !== request) return;
          raced = (evictions.current.get(oracleId) ?? 0) !== evictedAtStart;
        }
        // Every attempt raced a write. Treated as a read that failed rather than filed as
        // an answer, because it is one: no attempt saw a settled world.
        if (raced) {
          if (!standing) miss();
          giveUp();
          return;
        }
        answers.current.set(oracleId, (answers.current.get(oracleId) ?? 0) + 1);
        if (next) {
          file(oracleId, next);
          const card = next;
          const paint = () => {
            if (arrival) { setDoor(arrival.door); setComboFor(arrival.combo ? oracleId : null); }
            show(card);
          };
          if (cardDragLive() && shownRef.current !== null && shownRef.current !== oracleId) parked.current = { request, paint };
          else paint();
        } else {
          // A card the server could not find is the one result not worth keeping: it is
          // rare, and filing it would keep the card missing for the rest of the visit.
          cache.current.delete(oracleId);
          // A read that found nothing is a read that failed, and is treated exactly like
          // one that threw: whatever is painted stays painted. The reader is left on the
          // card they came from rather than on an empty screen, and a card that has gone
          // missing between two reads of it is not worth yanking out from under them.
          if (!standing) miss();
          giveUp();
        }
      } catch (e) {
        if (latest.current !== request) return;
        captureClientError("cards.detail-read", e);
        // Same reasoning: a failed re-ask leaves what is on screen alone.
        if (!standing) miss();
        giveUp();
      } finally {
        if (latest.current === request) {
          if (parked.current?.request !== request) setPendingOracleId(null);
          inFlight.current = null;
          const debt = owed.current;
          owed.current = null;
          // Only if that card is still the one on screen: a write on a card the reader has
          // since left costs nothing to forget, because its entry is already gone and the
          // next open pays for the read.
          if (debt !== null && debt === shownRef.current) void loadRef.current(debt);
          setSettleTick((t) => t + 1);
        }
      }
    },
    [fetchCard, prefetchCard, show, comboScope, comboCommanders, setSiblings, file, setEnterFrom, setEnterOffset, setEnterProgress, setEnterLeftFace],
  );
  useEffect(() => { loadRef.current = load; }, [load]);
  useEffect(
    () =>
      onCardDragFree(() => {
        const p = parked.current;
        parked.current = null;
        if (!p || latest.current !== p.request) return;
        p.paint();
        setPendingOracleId(null);
      }),
    [],
  );

  const returnFocusRef = usePagedReturnFocus({
    isPaging: () => shownRef.current !== null,
    getOpener: () => openerRef.current,
    resolveTarget: focusableOpener,
  });
  // THE FEED'S COMBO, OPENED ON ITS OWN (small items 12 PR 3b): the sheet with no card under it, read by variant. It is
  // not the card's own `comboSheet`: nothing is lifted, and a card opened from a plate stacks over it as over any sheet.
  const [feedCombo, setFeedCombo] = useState<{ variantId: string; combo: CardCombo | null; lead?: string } | null>(null);
  // The sheet is open on its shapes while the combo is read (Hugh, 2026-12-24), so a press on a feed row draws at once.
  const feedComboReading = feedCombo !== null && feedCombo.combo === null;
  // Bumped by every open and close, which is what abandons a read still in flight.
  const feedComboRead = useRef(0);
  const reopenAsCard = useRef<((oracleId: string, opts: { opener?: HTMLElement | null; combo?: boolean; comboVariantId?: string }) => void) | null>(null);
  const openFeedCombo = useCallback((oracleId: string, variantId: string, added: string | undefined, opener: HTMLElement | null | undefined, allowMissing: boolean) => {
    const mine = ++feedComboRead.current;
    const lead = added ? feedCopy.home.line.comboSheet(added) : undefined;
    // One opened before this session draws at once; where its pieces are is read again behind it.
    const key = `combo:${variantId}:${allowMissing}`;
    setFeedCombo({ variantId, combo: keptRead<CardCombo>(key) ?? null, lead });
    readAgain(key, () => getComboSheet(variantId, allowMissing)).then(
      (combo) => {
        if (feedComboRead.current !== mine) return;
        // A combo that cannot be shown (a piece gone, a limit) is today's behavior: the card's details, its combo block open.
        // One kept from earlier may be on screen: it leaves first, or the card would stack over a combo that is gone.
        if (!combo) {
          setFeedCombo(null);
          reopenAsCard.current?.(oracleId, { opener, combo: true, comboVariantId: variantId });
        } else setFeedCombo({ variantId, combo, lead });
      },
      () => {
        if (feedComboRead.current !== mine) return;
        // The one kept from earlier in the session stays, as it was.
        if (keptRead(key)) return;
        // A failed read says nothing to a sighted reader, so it is today's behavior too: the card's details (which
        // announce their own failure if the read fails again).
        setFeedCombo(null);
        reopenAsCard.current?.(oracleId, { opener, combo: true, comboVariantId: variantId });
      },
    );
  }, []);
  // Where the combo came from wants it back (the Show all sheet): run once, when the reader closes the combo view (its ✕, Escape,
  // the scrim or Back). Replaced by the next combo this opens and spent by the close, so it never fires for any other way the view ends.
  const feedComboClosed = useRef<(() => void) | null>(null);
  const closeFeedCombo = useCallback(() => {
    feedComboRead.current++;
    setFeedCombo(null);
    const back = feedComboClosed.current;
    feedComboClosed.current = null;
    back?.();
  }, []);

  const open = useCallback(
    (
      oracleId: string,
      list?: readonly Sibling[],
      atPrinting?: (PreferredPrinting & { imageUri?: string | null; backImageUri?: string | null; scryfallId?: string }) | null,
      opts?: { door?: boolean; art?: string | null; opener?: HTMLElement | null; combo?: boolean; comboVariantId?: string; comboOnly?: { added?: string; missing?: boolean }; view?: "fits"; onComboClosed?: () => void },
    ) => {
      warmCardModal();
      // Every open restates where it lands, so an older ask for Find a deck never outlives it.
      viewOnArrival.current = opts?.view === "fits" ? oracleId : null;
      // Every open restates what the feed's sheet was: a new open abandons a read of it still running.
      feedComboRead.current++;
      setFeedCombo((now) => (now?.combo ? now : null));
      if (opts?.combo && opts.comboVariantId && opts.comboOnly) {
        const focused = document.activeElement;
        const opener = opts && "opener" in opts ? opts.opener : focused instanceof HTMLElement && focused !== document.body ? focused : null;
        feedComboClosed.current = opts.onComboClosed ?? null;
        openFeedCombo(oracleId, opts.comboVariantId, opts.comboOnly.added, opener, opts.comboOnly.missing === true);
        return;
      }
      // The control this open came from, for the modal to hand focus back to. Set on every open, so an opener that
      // names none never inherits an older one. A caller that leaves the key out falls back to the control holding
      // focus now: the dialog's own capture is taken after the modal mounts and can read the modal's Close button,
      // which is gone by the time focus is handed back, so focus would land on <body>. A caller that passes
      // `opener: null` has said there is none (the dialog then uses its own capture), and is left to.
      const focused = document.activeElement;
      openerRef.current = opts && "opener" in opts
        ? (opts.opener ?? null)
        : focused instanceof HTMLElement && focused !== document.body ? focused : null;
      // A fresh open is a new card, not a step from one: no way back to an earlier partner chain.
      trailRef.current = [];
      setMinimized(false);
      setTrail([]);
      pendingPartner.current = null;
      // An open landing while a card drops replaces it rather than waiting for it to leave.
      if (leavingTimer.current !== null) {
        window.clearTimeout(leavingTimer.current);
        leavingTimer.current = null;
        setLeaving(false);
      }
      // A prefetch reading this card asked for its art already.
      if (opts?.art && !cache.current.has(oracleId) && prefetching.current?.oracleId !== oracleId) {
        preloadCardArt(opts.art);
      }
      // PENDING, not committed, and the door with it: the door belongs to the card the open asked
      // for, so it moves when that card arrives and a failed read leaves the card on screen as it was.
      // PENDING, not committed. A second open while the first card is still painted must
      // not take the first card's printing away from it: the read may fail, and `load`
      // deliberately leaves that card standing. The printing commits in `show`, when the
      // card it describes actually arrives — and only if the read that asked for it is
      // still the current one.
      // The combo whose sheet opens over this card once it lands (`openComboFor`); every open restates it, so a stale one never survives.
      comboVariantRef.current = opts?.combo && opts.comboVariantId ? { oracleId, variantId: opts.comboVariantId } : null;
      if (comboVariantRef.current) setComboVariantTick((n) => n + 1);
      void load(oracleId, list ?? [], atPrinting ?? null, { door: opts?.door ?? false, combo: opts?.combo ?? false });
    },
    [load, setMinimized, openFeedCombo],
  );
  useEffect(() => {
    reopenAsCard.current = (oracleId, opts) => open(oracleId, undefined, undefined, opts);
  }, [open]);

  // Fits your decks (swap tools PR 5b): the card the picker is open for, stacked over that card. The
  // door is drawn for a Commander-legal card and a reader with a deck, both off the card's own payload,
  // which leaves them absent when the gate's read fails (`fitsGate`), so no door is drawn then.
  const [fitsFor, setFitsFor] = useState<BrowseCard | null>(null);
  // COMBOS ONE PIECE AWAY (UI-3, OPEN-8): the combo a card's combo line opened, over that card. Owned
  // here, like the picker, because a sheet inside the card would be inside the card it lifts into the
  // held slot. `reread` is the card an Add changed: once the sheet has gone and the card is back, it
  // is evicted so its block reads again (the partner now in the deck).
  const [comboSheet, setComboSheet] = useState<{ card: BrowseCard; combo: CardCombo } | null>(null);
  const comboReread = useRef<string | null>(null);
  // What the reader did on the read's rows, and whether a read is running, are kept per card for the
  // visit, so neither is lost to that round trip. The card whose view is up is `fitsViewFor`, above.
  const [fitsMemory, setFitsMemory] = useState<Record<string, FitsViewMemory>>({});
  const [fitsReading, setFitsReading] = useState<ReadonlySet<string>>(() => new Set());
  const fitsDoor = (c: BrowseCard) => (c.commanderLegal && c.hasDecks
    ? (c.fitsRead ? () => setFitsViewFor(c.oracleId) : () => setFitsFor(c))
    : null);
  // Back to the details plays the view's leave first (`anim-view-out`, 160ms); reduced motion swaps.
  const [fitsLeaving, setFitsLeaving] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveView = useCallback(() => {
    if (leaveTimer.current) return;
    const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      setFitsViewFor(null);
      return;
    }
    setFitsLeaving(true);
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = null;
      setFitsLeaving(false);
      setFitsViewFor(null);
    }, VIEW_LEAVE_MS);
  }, []);
  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);
  const markReading = useCallback((oracleId: string, on: boolean) => {
    setFitsReading((prev) => {
      if (prev.has(oracleId) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(oracleId); else next.delete(oracleId);
      return next;
    });
  }, []);

  // The card a sheet lifted out of the live slot (see `registerSheet`), read by `close`.
  const heldRef = useRef<Held | null>(null);

  // Bumping `latest` is what abandons an in-flight fetch: without it, a card
  // requested before the close lands afterwards and re-opens the modal.
  // `failed` is cleared too, or the live region keeps announcing a failure the
  // reader has already dismissed.
  const close = useCallback(() => {
    latest.current++;
    inFlight.current = null;
    owed.current = null;
    // Or a read abandoned by the close could still commit its printing onto the next card
    // the reader opens.
    pendingAt.current = null;
    viewOnArrival.current = null;
    show(null);
    setPendingOracleId(null);
    setFailed(false);
    setMissed(null);
    setDoor(false);
    setComboFor(null);
    comboVariantRef.current = null;
    setMinimized(false);
    // The picker sits over a HELD card, and a card opened from the picker stacks over both. Closing
    // that top card is a step back to the picker, the stand-ins sheet's rule, so only a close with
    // nothing held (the picker's own card going) takes the picker with it.
    if (heldRef.current === null) {
      setFitsFor(null);
      setFitsViewFor(null);
      setComboSheet(null);
    }
    // The live slot's trail goes with its card. A held card's own is in `Held`.
    trailRef.current = [];
    setTrail([]);
    pendingPartner.current = null;
  }, [show, setFitsFor, setMinimized]);

  // One step back along the live slot's partner trail: the card the partner was opened from, exactly
  // as it was. False when there is nowhere to step back to.
  const stepBack = useCallback(() => {
    const back = trailRef.current.at(-1);
    if (!back) return false;
    pendingPartner.current = null;
    const next = trailRef.current.slice(0, -1);
    trailRef.current = next;
    setTrail(next);
    latest.current++;
    inFlight.current = null;
    owed.current = null;
    pendingAt.current = null;
    openRef.current = back.card.oracleId;
    shownRef.current = back.card.oracleId;
    setEnterFrom(null);
    setCard(back.card);
    setSiblingList(back.siblings);
    setOpenAt(back.openAt);
    setDoor(back.door);
    setPendingOracleId(null);
    setFailed(false);
    return true;
  }, [setEnterFrom]);

  // Every close of the live card goes through here: the ✕ or the pill, Escape, hardware Back and
  // the backdrop. A card over a sheet on the phone drops before it goes (stacked sheets R1: "the
  // card drops in about two-thirds of its rise", never sideways); anywhere else, and under reduced motion, it is a swap.
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);
  const dismiss = useCallback(() => {
    if (leavingTimer.current !== null) return;
    if (stepBack()) return;
    // A card stacked over a sheet within the stack (the picker's combo card) goes back to that sheet, which is not
    // leaving the card details: only a close with nothing held is a dismissal.
    const leaving = heldRef.current === null;
    const phone = !window.matchMedia?.("(min-width: 768px)")?.matches;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (sheetsBelow === 0 || !phone || still) {
      close();
      if (leaving) onDismissRef.current?.();
      return;
    }
    setLeaving(true);
    leavingTimer.current = window.setTimeout(() => {
      leavingTimer.current = null;
      setLeaving(false);
      close();
      if (leaving) onDismissRef.current?.();
    }, STACK_DROP_MS);
  }, [close, sheetsBelow, stepBack]);
  useEffect(() => () => {
    if (leavingTimer.current !== null) window.clearTimeout(leavingTimer.current);
  }, []);

  // The card a sheet opened OVER (the door's stand-ins sheet): lifted out of the live slot while the
  // sheet is up, so a card opened from the sheet stacks over both instead of replacing it, and put
  // back, with its list, printing and door, when the sheet goes.
  const live = useRef({ card, siblings, openAt, door });
  // A combo partner, through the same `load` that pages, with the card it was reached from put on
  // the trail first. It arrives without the Shopping door: the partner was reached from the combo
  // block, not a Shopping row.
  const selectPartner = useCallback((oracleId: string, label?: string) => {
    const from = live.current;
    pendingPartner.current = from.card && from.card.oracleId !== oracleId
      ? { from: { card: from.card, siblings: from.siblings, openAt: from.openAt, door: from.door, ...(label ? { label } : {}) }, to: oracleId }
      : null;
    void load(oracleId, undefined, undefined, { door: false });
  }, [load]);
  useEffect(() => {
    live.current = { card, siblings, openAt, door };
  });
  const registerSheet = useCallback((label?: string, footer?: SheetFooter, overCard = false, kind?: string) => {
    const token = {};
    setSheets((list) => [...list, { token, label, footer, kind }]);
    const lifting = overCard ? live.current : null;
    if (lifting?.card) {
      const held: Held = {
        card: lifting.card, siblings: lifting.siblings, openAt: lifting.openAt, door: lifting.door, opener: openerRef.current,
        trail: trailRef.current, at: slotRef.current,
      };
      trailRef.current = [];
      setTrail([]);
      pendingPartner.current = null;
      heldRef.current = held;
      setHeld(held);
      latest.current++;
      inFlight.current = null;
      owed.current = null;
      pendingAt.current = null;
      openRef.current = null;
      shownRef.current = null;
      setCard(null);
      setPendingOracleId(null);
      setFailed(false);
      setDoor(false);
      setComboFor(null);
      comboVariantRef.current = null;
    }
    return () => {
      setSheets((list) => list.filter((entry) => entry.token !== token));
      const back = lifting?.card ? heldRef.current : null;
      if (!back) return;
      heldRef.current = null;
      setHeld(null);
      latest.current++;
      inFlight.current = null;
      pendingAt.current = null;
      openRef.current = back.card.oracleId;
      shownRef.current = back.card.oracleId;
      setCard(back.card);
      setSiblingList(back.siblings);
      // Back at the position it was lifted from, so a card listed twice keeps its key and its count.
      slotRef.current = back.at;
      setSlot(back.at);
      askedSlot.current = null;
      setOpenAt(back.openAt);
      setDoor(back.door);
      // A card opened from the sheet took the opener slot; the card coming back takes its own, and
      // its own way back along the partners it came through.
      openerRef.current = back.opener;
      trailRef.current = back.trail;
      setTrail(back.trail);
      pendingPartner.current = null;
    };
  }, []);

  const [doorRender, setDoorRender] = useState<CardDoor | null>(null);
  const registerDoor = useCallback((render: CardDoor) => {
    setDoorRender(() => render);
    return () => setDoorRender((current: CardDoor | null) => (current === render ? null : current));
  }, []);

  const [receiptLinkRender, setReceiptLinkRender] = useState<ReceiptLink | null>(null);
  const [commanderBoxRender, setCommanderBoxRender] = useState<CommanderBox | null>(null);
  const registerCommanderBox = useCallback((render: CommanderBox) => {
    setCommanderBoxRender(() => render);
    return () => setCommanderBoxRender((current: CommanderBox | null) => (current === render ? null : current));
  }, []);
  const registerReceiptLink = useCallback((render: ReceiptLink) => {
    setReceiptLinkRender(() => render);
    return () => setReceiptLinkRender((current: ReceiptLink | null) => (current === render ? null : current));
  }, []);

  const evict = useCallback(
    /**
     * `reread: false` drops the entry and stops there, for a caller whose write has not
     * started yet. The re-read below is only sound AFTER a write — before one it fetches
     * the state the write is about to replace, which is filed by nothing and paid for by
     * everyone: an art pick fired two reads of the card, and the first was guaranteed
     * stale by construction.
     */
    (oracleId: string, { reread = true }: { reread?: boolean } = {}) => {
      cache.current.delete(oracleId);
      setReadArt((m) => {
        if (!m.has(oracleId)) return m;
        const next = new Map(m);
        next.delete(oracleId);
        return next;
      });
      evictions.current.set(oracleId, (evictions.current.get(oracleId) ?? 0) + 1);
      // Dropping the entry is not enough when the evicted card is the one on screen. A read
      // taken inside the write's own window answers with what the write has not replaced
      // yet, and if it lands before the write does, nothing about it looks raced: it is
      // filed and painted as the current answer, and the reader sits on the printing they
      // replaced until they close and reopen. Re-reading here is what ends that window —
      // the read it starts is from after the write, by construction.
      if (!reread) return;
      if (inFlight.current === oracleId) return;
      if (openRef.current === oracleId) void load(oracleId);
      else if (shownRef.current === oracleId) owed.current = oracleId;
    },
    [load],
  );

  // Edit copies: the card whose sheet is up (or whose save is still out). The sheet slides over the card's details,
  // which stay up under it, covered (Hugh, 2026-12-23: "slide the Edit copies shelf over card details"), so neither
  // way across shows the page behind. Cleared by the host when it has nothing left to show.
  const [editing, setEditing] = useState<{ card: EditCardRef; opener: HTMLElement | null; n: number } | null>(null);
  // Whether the sheet itself is up: the card is covered only from the frame the sheet is drawn, never while its code loads.
  const [editCovers, setEditCovers] = useState(false);
  // Until it is, the card is live: paged or closed meanwhile, the press is dropped, or the sheet would arrive over another card.
  // Once it has been, a save may still be out with the sheet gone, and the host stays to say how it went.
  const editStood = useRef(false);
  const coverEdit = useCallback((covers: boolean) => {
    if (covers) editStood.current = true;
    setEditCovers(covers);
  }, []);
  const liveId = card?.oracleId ?? null;
  useEffect(() => {
    if (!editStood.current) setEditing((now) => (now !== null && now.card.oracleId !== liveId ? null : now));
  }, [liveId]);
  const editCount = useRef(0);
  const startEdit = useCallback(
    (c: BrowseCard, printingId?: string) => {
      editStood.current = false;
      setEditing({
        card: { oracleId: c.oracleId, name: c.name, imageUri: c.imageUri, ...(printingId ? { printingId } : {}), ...(c.kind ? { kind: c.kind } : {}) },
        opener: document.activeElement instanceof HTMLElement ? document.activeElement : null,
        n: ++editCount.current,
      });
    },
    [],
  );
  useEffect(() => {
    if (card === null || !editOn) return;
    void EditCopiesHost.fetch();
  }, [card, editOn]);
  const editedId = editing?.card.oracleId ?? null;
  const prepared = useRef(false);
  // The sheet has saved and gone: the card under it is drawn as the save left it.
  const redrawEdited = useCallback((ownedDelta?: number, finishes?: FinishSplit) => {
    if (editedId === null) return;
    if (ownedDelta !== undefined) {
      // An optimistic save: the card's owned count moves at once by what was saved. The read that follows (`refreshEdited`, when
      // the write has landed) replaces it with the truth, which is also the roll back. No read here: it would race the write.
      const hit = cache.current.get(editedId) ?? live.current.card;
      if (hit?.oracleId !== editedId) return;
      // Token foil: the saved finish split rides along, so the glint and film are right at once too (`reopenedCard`).
      const next = reopenedCard(hit, ownedDelta, finishes);
      cache.current.set(editedId, next);
      show(next);
      return;
    }
    // Dropped without a re-read: the card is read again by the load below, after the write. Not when `prepareEdited` already did
    // both, which would drop the entry it just filed.
    if (!prepared.current) evict(editedId, { reread: false });
    prepared.current = false;
    void load(editedId);
  }, [editedId, evict, load, show]);
  const refreshEdited = useCallback(() => {
    if (editedId !== null) evict(editedId);
  }, [editedId, evict]);
  // By number: a save still out when Edit copies is pressed again must not take the new sheet down as it settles.
  const doneEditing = useCallback((n: number) => setEditing((now) => (now?.n === n ? null : now)), []);
  // The card goes once the sheet's own history entry is off: two dialogs leaving in one commit would strand the lower
  // one's entry, and the next Back would do nothing. From an effect, so the sheet's release is queued first.
  const [editGone, setEditGone] = useState(false);
  const closeEdited = useCallback(() => setEditGone(true), []);
  useEffect(() => {
    if (!editGone) return;
    return afterDialogsReleased(() => {
      setEditGone(false);
      close();
    });
  }, [editGone, close]);

  // The combo sheet's way back is its close: the sheet unmounts and its registration puts the card back.
  const closeComboSheet = useCallback(() => setComboSheet(null), []);
  // An Add from the combo WROTE: the card it was opened from is read anew once it is the live card again,
  // whatever happens to the sheet meanwhile (Back or × while the Add was pending unmounts it). Owned here,
  // so the write's consequence outlives the sheet; the tick re-runs the effect when the sheet is already gone.
  const comboSheetCard = comboSheet?.card.oracleId ?? null;
  const [comboRereadTick, setComboRereadTick] = useState(0);
  const comboAddLanded = useCallback(() => {
    comboReread.current = comboSheetCard;
    setComboRereadTick((n) => n + 1);
  }, [comboSheetCard]);
  // A card stacked over the sheet (a partner's plate pressed), shown or loading: the third layer.
  const cardOverComboRef = useRef(false);
  const cardOverCombo = held !== null && (card !== null || pendingOracleId !== null);
  useEffect(() => {
    cardOverComboRef.current = cardOverCombo;
  }, [cardOverCombo]);
  // The Add settled (the redrawn page landed): back to the card, unless the reader has since opened a
  // card over the sheet, which must not be dismissed from under them.
  const comboAddSettled = useCallback(() => {
    if (!cardOverComboRef.current) setComboSheet(null);
  }, []);
  // Focus back on the line that opened the sheet once its card is live again. The dialog's own return
  // ran while the card was still covered (inert), so it found nothing to land on. After an Add the card
  // is read anew and its line moves to `Whole in this deck` (a different list, so a new button): the
  // focus waits for that read to land (`comboFocusAwait`, the card as it was when evicted).
  const comboFocusRef = useRef<string | null>(null);
  // The `settleTick` the re-read must pass: success, failure and a null answer all settle it.
  const comboFocusAwait = useRef<number | null>(null);
  // After the sheet's own cleanup has put the card back in the live slot (a child's unmount runs first).
  useEffect(() => {
    const id = comboReread.current;
    if (comboSheet !== null || held !== null || id === null) return;
    comboReread.current = null;
    if (comboFocusRef.current !== null && card?.oracleId === id) comboFocusAwait.current = settleTick;
    evict(id);
  }, [comboSheet, held, comboRereadTick, evict, card, settleTick]);
  useEffect(() => {
    const variantId = comboFocusRef.current;
    if (comboSheet !== null || held !== null || variantId === null) return;
    // The re-read has not settled yet: the line on screen is about to be replaced.
    if (comboFocusAwait.current !== null && settleTick <= comboFocusAwait.current) return;
    comboFocusAwait.current = null;
    comboFocusRef.current = null;
    const frame = requestAnimationFrame(() => {
      // Never over a control the reader has reached since.
      const active = document.activeElement;
      if (active && active !== document.body) return;
      const target =
        document.querySelector<HTMLElement>(`[data-combo-line="${CSS.escape(variantId)}"] [data-combo-press]`) ??
        document.querySelector<HTMLElement>("[data-testid=combo-partners-block] button[aria-expanded]");
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [comboSheet, held, settleTick]);
  const openComboSheet = useCallback((card: BrowseCard, combo: CardCombo) => {
    comboFocusRef.current = combo.variantId;
    setComboSheet({ card, combo });
  }, []);
  // The card a combo open named a variant for has landed: its sheet opens over it, straight from the stored variant (a feed
  // item's or a push's). Spent once, and only on that card; a variant the card's list lacks leaves the block open.
  useEffect(() => {
    const want = comboVariantRef.current;
    if (!want || card?.oracleId !== want.oracleId) return;
    // Spent the moment its card is live, whether or not a sheet is already up: it never waits to fire later.
    comboVariantRef.current = null;
    if (comboSheet !== null || held !== null) return;
    const combo = card.cardCombos?.combos.find((c) => c.variantId === want.variantId);
    if (combo) openComboSheet(card, combo);
  }, [card, comboSheet, held, openComboSheet, comboVariantTick]);

  const prefetch = useCallback(
    (oracleId: string, art?: string | null) => {
      warmCardModal();
      // Yields to every read already running: a prefetch is a guess, and a second request
      // beside the one the reader is waiting on only slows that one down.
      if (!prefetchCard || cache.current.has(oracleId) || inFlight.current !== null || prefetching.current) return undefined;
      if (art) preloadCardArt(art);
      const evictedAt = evictions.current.get(oracleId) ?? 0;
      const scope = comboScope;
      const commanders = comboCommanders;
      const answeredAt = answers.current.get(oracleId) ?? 0;
      const entry = {
        oracleId,
        scope,
        evictedAt,
        answeredAt,
        read: (commanders ? prefetchCard(oracleId, scope, commanders) : prefetchCard(oracleId, scope)).then(
          (next) => {
            // Filed only if nothing moved under it: an eviction since it started means a write
            // it may have read the wrong side of, and a new scope means a different question.
            // Nor once a press has settled the card meanwhile: its action outran the wait, and
            // its answer is newer than this one, a card found missing included.
            if (
              next &&
              (answers.current.get(oracleId) ?? 0) === answeredAt &&
              (evictions.current.get(oracleId) ?? 0) === evictedAt &&
              scope === comboScopeRef.current
            ) {
              file(oracleId, next);
            }
            return next;
          },
          () => undefined,
        ),
      };
      prefetching.current = entry;
      return entry.read.finally(() => {
        if (prefetching.current === entry) prefetching.current = null;
      });
    },
    [prefetchCard, comboScope, comboCommanders, file],
  );

  // The card read again while the edit sheet is still up on `Saving…`: the host awaits this before it closes the sheet, so the
  // details under it are drawn from the cache in the same pass instead of changing after a pause. Best effort: a prefetch
  // yields to a read already running and a failed one files nothing, which leaves `redrawEdited` to read it as before.
  const prepareEdited = useCallback(async () => {
    if (editedId === null) return;
    // Dropped without a re-read: the card is read again below, after the write.
    evict(editedId, { reread: false });
    prepared.current = true;
    await prefetch(editedId);
  }, [editedId, evict, prefetch]);
  const sessionActive =
    card !== null || shownPending !== null || held !== null || comboSheet !== null || feedCombo !== null || fitsFor !== null || editing !== null;
  const openOracleId = card?.oracleId ?? null;
  const actions = useMemo<CardDetailActions>(
    () => ({
      open,
      prefetch,
      setSiblings,
      evict,
      close,
      deckId,
      deckOracleIds: deckOracleIds ?? EMPTY_IDS,
      registerSheet,
      registerDoor,
      registerReceiptLink,
      registerCommanderBox,
    }),
    [open, prefetch, setSiblings, evict, close, deckId, deckOracleIds, registerSheet, registerDoor, registerReceiptLink, registerCommanderBox],
  );
  // The four fields that move on every page live in a store, not in the actions context: a surface behind
  // the modal that reads only actions, or one slice through `useCardDetailSelect`, is not re-rendered by a
  // swipe. Measured on Collection's rows view: each page re-rendered the whole list (~100ms of script on a
  // desktop, a long task per swipe) because the list's owner read the context for `openOracleId`.
  const [store] = useState(() => createCardDetailStore({ openOracleId, pendingOracleId: shownPending, sessionActive, revealing: leaving }));
  // Set after the commit, so a selector reads the previous slice during it; `useSyncExternalStore` re-renders those
  // readers synchronously, before paint.
  useLayoutEffect(() => {
    store.set({ openOracleId, pendingOracleId: shownPending, sessionActive, revealing: leaving });
  }, [store, openOracleId, shownPending, sessionActive, leaving]);
  const split = useMemo(() => ({ actions, store }), [actions, store]);
  const value = useMemo<CardDetailContextValue>(
    () => ({ ...actions, pendingOracleId: shownPending, openOracleId, sessionActive, revealing: leaving }),
    [actions, shownPending, openOracleId, sessionActive, leaving],
  );

  const index = card ? (siblings[slot]?.oracleId === card.oracleId ? slot : siblingIds.indexOf(card.oracleId)) : -1;
  // The live card's mount key. A card listed ONCE keys on its oracle id, so a list that reorders under it (a filter
  // change) keeps it mounted. A card listed more than once (a set's printings of one card: Nemata at #209, #308, #349)
  // keys on its position too: a page between two of its printings lands on the same oracle id, and under that one key
  // the modal never remounted, so the swipe's band stayed where the release left it and the carousel froze (#3964).
  const liveKey = card && index >= 0 && siblingIds.indexOf(card.oracleId) !== siblingIds.lastIndexOf(card.oracleId)
    ? `${card.oracleId}#${index}`
    : card?.oracleId ?? "";

  // READ AHEAD BOTH WAYS once a card has arrived (carousel handoff note 2: "Today nothing reads
  // ahead"). The next card first, since paging forward is the common press, then the previous one (already filed when
  // the reader paged forward onto this card, so free), then the card after next; each when the read before it settles. Through `prefetch` and nothing else, so a page landing
  // mid-read waits on it (`PAGE_HEDGE_MS`, then hedges), and a neighbor already
  // cached costs nothing. `prefetch` yields to any read in flight, so the card's own re-read of a
  // cache hit goes first: this effect retries on `settleTick` once that re-read settles, whether
  // or not it brings back a new `card` — a failed or missing correction leaves the shown card
  // exactly as `show(hit)` set it, with nothing else to re-run the effect.
  // The live card's list: with a card held under a sheet, that is the TOP card's, which pages its
  // own list (carousel PR 4, call #9). The held card pages nothing and reads nothing ahead.
  // TWO cards forward and one back (Hugh, 2026-12-20): with one, a swipe made before the next card's read had
  // answered (a cell connection's round trip is longer than a reading-pace swipe) held on the card being left. Two
  // keep a read in hand while the next one goes out, and still one read per page in the steady state.
  const nextId = index >= 0 && index < siblingIds.length - 1 ? siblingIds[index + 1] : null;
  const afterNextId = index >= 0 && index < siblingIds.length - 2 ? siblingIds[index + 2] : null;
  const prevId = index > 0 ? siblingIds[index - 1] : null;
  useEffect(() => {
    if (!card || (nextId === null && prevId === null)) return;
    const shownId = card.oracleId;
    const order = [nextId, prevId, afterNextId].filter((id): id is string => id !== null);
    let cancelled = false;
    void (async () => {
      for (const id of order) {
        // Twice at most per neighbor: now, and once more after a speculative read ALREADY running
        // settles (an intent prefetch of another card, or the cold prefetch a press outwaited),
        // since the provider keeps one at a time and `prefetch` starts nothing beside it.
        for (let attempt = 0; attempt < 2; attempt += 1) {
          if (cancelled || shownRef.current !== shownId) return;
          const read = prefetch(id);
          if (read) { await read; break; }
          const running = prefetching.current?.read;
          // Cached already, or the card's own re-read is running: this effect runs again when that
          // re-read shows the card.
          if (!running) break;
          await running;
        }
      }
    })();
    return () => { cancelled = true; };
  }, [card, nextId, afterNextId, prevId, prefetch, settleTick]);
  // See `openAt`: the printing applies to one card, and the card on screen is not always
  // the one that was asked for.
  const openAtPrinting = card && openAt?.oracleId === card.oracleId ? openAt.printing : null;
  const paging = index >= 0 && siblings.length > 1;
  const heldIndex = !held ? -1 : held.siblings[held.at]?.oracleId === held.card.oracleId ? held.at : held.siblings.findIndex((s) => s.oracleId === held.card.oracleId);
  // The live card's key as it was when lifted (`liveKey`), so a card listed twice stays mounted under the sheet too.
  const heldKey = held && held.siblings.filter((s) => s.oracleId === held.card.oracleId).length > 1 && heldIndex >= 0
    ? `${held.card.oracleId}#${heldIndex}`
    : held?.card.oracleId ?? "";
  const liveDoor = Boolean(card && door && doorRender && doorRender(card.oracleId, "art") !== null);
  // I got it's link for the live card, when a Shopping row opened it and the list bills it (`GotItDoorRegistration`
  // answers null for a card it does not): it takes the receipt's one link slot, ahead of Add to collection (O2).
  const liveReceiptLink: ReactNode = card && door && receiptLinkRender ? (receiptLinkRender(card.oracleId) ?? null) : null;
  // The slot is Shopping's whenever a Shopping row opened the card and I got it has registered its link, whatever the
  // link answers for this card (O2): a card the list no longer bills (the purchase took it off) draws neither link,
  // never Add to collection in Bought this card?'s place.
  const shoppingSlot = Boolean(card && door && receiptLinkRender);
  // The action refreshes the page itself (`refresh()`), so every row, the art and the prices
  // move to the new pick together.
  const deckTokens = useDeckTokens();
  // The deck's pick, held here from the press until the page's own picks catch up. Without it a card reopened
  // while the write and its refresh are in flight opens on the pick the deck held before. A fresh `deckPrintingPicks`
  // always wins and drops this, during render (the convention for every optimistic copy of a served list).
  const [savedPicks, setSavedPicks] = useState<ReadonlyMap<string, PreferredPrinting>>(() => new Map());
  const [servedPicks, setServedPicks] = useState(deckPrintingPicks);
  if (servedPicks !== deckPrintingPicks) {
    setServedPicks(deckPrintingPicks);
    if (savedPicks.size > 0) setSavedPicks(new Map());
  }
  const saveDeckPrinting = useCallback(
    async (oracleId: string, p: PreferredPrinting) => {
      if (deckId === null) return false;
      // The modal calls this inside its write transition, and an update made in that scope waits for the write to
      // finish: the very lag this holds the pick to remove. A microtask leaves the scope, so the pick paints now.
      queueMicrotask(() => setSavedPicks((prev) => new Map(prev).set(oracleId, p)));
      const ok = (await setDeckPrinting(deckId, oracleId, p)).ok;
      // A refused write holds no pick: the modal settles back on what the server still has. Only this call's own
      // pick is dropped: a newer pick on the same card, still in flight, stays.
      if (!ok) {
        setSavedPicks((prev) => {
          if (prev.get(oracleId) !== p) return prev;
          const next = new Map(prev);
          next.delete(oracleId);
          return next;
        });
      }
      return ok;
    },
    [deckId],
  );
  // One of the deck's TOKENS (token printings TP2): the same picker, offering the printings the player holds
  // of it (`loadTokenDetail`), with the deck's own pick. Only on the deck page itself, with the switch on, which
  // is when the deck's tokens are in context.
  const saveDeckTokenPrinting = useCallback(
    async (oracleId: string, p: PreferredPrinting) =>
      deckId !== null && (await setDeckTokenPrinting(deckId, oracleId, p)).ok,
    [deckId],
  );
  const deckPrintingFor = (oracleId: string): DeckPrintingScope | undefined => {
    const token = deckId !== null && deckTokens?.deckId === deckId && deckTokens.read.status === "ok"
      ? deckTokens.read.tokens.find((t) => t.oracleId === oracleId && t.makers.length > 0)
      : undefined;
    if (token) return { pick: token.printingPick, save: (p) => saveDeckTokenPrinting(oracleId, p) };
    if (deckPrintingPicks === null) return undefined;
    const pick = savedPicks.get(oracleId) ?? deckPickFor(deckPrintingPicks, deckId, deckOracleIds, oracleId);
    // The deck page: a card the deck holds picks for it.
    if (deckId !== null) {
      return (deckOracleIds ?? EMPTY_IDS).has(oracleId)
        ? { pick, save: (p) => saveDeckPrinting(oracleId, p) }
        : undefined;
    }
    // A deck surface with no deck write (the review screen, the update diff, E9): a picked card
    // opens on the deck's printing, with no picker; an unpicked one is today's modal, which already
    // shows the Collection's printing the deck falls back to.
    return pick ? { pick } : undefined;
  };

  // The desktop neighbor plates (handoff decision 2): the card either side of the one on
  // screen, or null at a list's end — same bound as `nextId`/`prevId` above, which read the
  // same positions to prefetch them.
  const plate = (s: SiblingCard | undefined): SiblingCard | null => {
    if (!s) return null;
    const readCard = readArt.get(s.oracleId);
    return plateFor(s, {
      viewed: viewPrintings?.[s.oracleId] ?? s.printing,
      read: readCard,
      // The pick the neighbor's own details open on (`deckPrintingFor`): a card's from the deck's card picks, a
      // token's from the deck's token read, so a peek of a picked token never draws the held default (#3439).
      pick: readCard ? deckPrintingFor(s.oracleId)?.pick ?? null : null,
      wanted: browsePrintings ? readCard?.wishlist?.printingId : null,
    });
  };
  const prevSibling = paging && index > 0 ? plate(siblings[index - 1]) : null;
  const nextSibling = paging && index < siblings.length - 1 ? plate(siblings[index + 1]) : null;
  // The art up to PRELOAD_REACH cards either side, fetched ahead so a swipe lands on art already loaded (#3450). The plate's
  // art, which is the printing each card's details will show when paged onto.
  usePreloadArt(preloadWindow(siblings.length, paging ? index : -1, (at) => plate(siblings[at])?.imageUri));
  // Announced once the paged card has actually arrived, never on the first open (decision 8:
  // "First open announces nothing new"). `enterFrom` is null on a fresh open and on any card
  // change that is not a page (the combo block's partner swap, for one), so this effect is
  // silent there by construction.
  useEffect(() => {
    if (!card || enterFrom === null) return;
    // The render carrying a fresh `enterFrom` usually still shows the card being left, since
    // `load` has not resolved yet — wait for the one that actually shows the target.
    if (card.oracleId !== enterTargetId.current) return;
    announce(cardCarouselCopy.arrived(card.name, index + 1, siblings.length));
    // Cleared once read: a `CardModal` instance is keyed on oracle id and captures `enterFrom`
    // at its own mount for focus and motion, so clearing the provider's copy here cannot take
    // that back from an instance that already has it.
    setEnterFrom(null);
    // `index`/`siblings.length` are read, not watched: this fires once per `enterFrom`
    // transition, not on every reorder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, enterFrom]);
  const announceAtStart = useCallback(() => announce(cardCarouselCopy.firstCard), [announce]);
  const announceAtEnd = useCallback(() => announce(cardCarouselCopy.lastCard), [announce]);
  // Prev, Next and the peeks go through the same `load` a partner does, declaring the page; built fresh each render, as the
  // inline handlers were, and shared by both slots that draw the live card.
  // Pages count from the card being READ, while a page's read is still out: from the card on screen, a second swipe
  // inside that read asked for the very card already on its way, and the swipe went nowhere (rapid swipes, 6 of 10
  // registered on `probe:carousel-pace`). The latest read wins (`latest`), so a run of swipes lands on the last card asked.
  const pendingIndex = index >= 0 && pendingOracleId !== null
    ? (siblings[pendingSlot]?.oracleId === pendingOracleId ? pendingSlot : siblingIds.indexOf(pendingOracleId))
    : -1;
  const pager = usePagingHandlers({
    index: pendingIndex >= 0 ? pendingIndex : index,
    count: siblings.length,
    // An entry standing for a printing (a set page's cell) is viewed at it; any other page passes none, as before.
    go: (to, from, offset, progress, leftFace) => { void load(siblingIds[to], undefined, siblings[to]?.printing, undefined, from, offset, progress, leftFace, to); },
    atStart: announceAtStart,
    atEnd: announceAtEnd,
  });


  // A page is a new modal, and the page behind stays held from one to the next: handing it back in between restyled the
  // whole list inside the slide. Off for every state where the live card is not the layer in front.
  useKeepInert(card !== null && !leaving && !held && !(editing !== null && editCovers));

  const missedLine: SocialToastState | null = missed && {
    id: missed.id,
    text: cardDetailCopy.openFailed,
    retry: {
      label: cardDetailCopy.retry,
      run: () => {
        // In a window the line goes with the press, so focus goes to the card it asks for rather than to <body>.
        if (missed.slot) openerRef.current?.focus({ preventScroll: true });
        viewOnArrival.current = missed.fits ? missed.open[0] : null;
        void load(...missed.open);
      },
    },
  };

  return (
    <CardDetailActionsContext.Provider value={split}>
    <CardDetailContext.Provider value={value}>
     <ChangeDoorContext.Provider value={renderChangeDoor}>
      {children}
      {/* The fetch is invisible until the modal mounts, so the wait is announced here. */}
      <div aria-live="polite" className="sr-only">
        {shownPending || feedComboReading ? cardDetailCopy.loading : failed && !missed ? cardDetailCopy.unavailable : ""}
      </div>
      <SocialToast
        toast={missed && !missed.slot ? missedLine : null}
        // Both, or closing the toast would announce the failure a second time.
        onDone={() => { setMissed(null); setFailed(false); }}
      />
      {missed?.slot ? createPortal(<SheetLine line={missedLine} className="px-[18px] pt-[4px] pb-[10px] [border-top:1px_solid_var(--border)]" />, missed.slot) : null}
      {/* The carousel's own region (handoff decision 8), separate from the one above: the
          modal is keyed per card and remounts empty on every page, so the thing that
          survives a page — the provider — is what owns an announcement that must. */}
      <div aria-live="polite" className="sr-only">{pagingAnnouncement}</div>
      {/* The feed's own sheet draws BEFORE the live card, so a card opened from a plate paints over it (same layer, later in the tree). */}
      {feedCombo ? (
        <CardComboSheet
          key={feedCombo.variantId}
          combo={feedCombo.combo}
          lead={feedCombo.lead}
          inScope={false}
          deckId={null}
          onClose={closeFeedCombo}
          onAddLanded={NOOP}
          onAddSettled={NOOP}
        />
      ) : null}
      {held ? (
        <CardModal
          // The same slot and key the card was open in, so lifting it under the sheet keeps it
          // mounted: its scroll and its expanded state are where the reader left them.
          key={heldKey}
          card={held.card}
          deckId={deckId}
          deckPage={deckPage}
          deckName={deckName}
          deckHolds={(deckOracleIds ?? EMPTY_IDS).has(held.card.oracleId)}
          deckPrinting={deckPrintingFor(held.card.oracleId)}
          openAtPrinting={held.openAt?.oracleId === held.card.oracleId ? held.openAt.printing : null}
          position={heldIndex >= 0 && held.siblings.length > 1 ? heldIndex + 1 : 1}
          total={heldIndex >= 0 && held.siblings.length > 1 ? held.siblings.length : 1}
          onClose={NOOP}
          returnFocusRef={returnFocusRef}
          covered
          door={held.door && doorRender ? (layout) => doorRender(held.card.oracleId, layout) : null}
          receiptLink={held.door && receiptLinkRender ? receiptLinkRender(held.card.oracleId) : null}
          commanderBox={commanderBoxRender ? commanderBoxRender(held.card.oracleId) : null}
          // Kept mounted under the picker it opened, so its close can hand focus back to the door.
          onFindDeck={fitsDoor(held.card)}
          fitsOpen={fitsFor !== null}
          // Under its own combo sheet, the card keeps drawing its lines as it did (covered, so inert).
          onOpenCombo={comboSheet?.card.oracleId === held.card.oracleId ? NOOP : null}
          onPrev={null}
          onNext={null}
        />
      ) : card ? (
        <CardModal
          // Paging must not carry the previous card's expanded printing region or its
          // optimistic art pick across — same reason the collection browser remounts.
          key={liveKey}
          card={card}
          deckId={deckId}
          deckPage={deckPage}
          deckName={deckName}
          deckHolds={(deckOracleIds ?? EMPTY_IDS).has(card.oracleId)}
          onShowTokens={deckId && sheetsBelow === 0 && partnerOf === null ? () => { close(); landOnDeckTokens(); } : null}
          deckPrinting={deckPrintingFor(card.oracleId)}
          onProxyWrite={() => evict(card.oracleId)}
          onWishlistWrite={onWishlistWrite}
          openAtPrinting={openAtPrinting}
          onArtChange={(art, settled) => {
            // Dropped on both calls, re-read on the settled one alone: the optimistic call
            // precedes the write, so a read started there answers with the preference the
            // write has not replaced yet.
            evict(card.oracleId, { reread: settled });
            onArtChange?.(card.oracleId, art);
          }}
          position={paging ? index + 1 : 1}
          total={paging ? siblings.length : 1}
          onClose={dismiss}
          returnFocusRef={returnFocusRef}
          stacked={sheetsBelow > 0 || partnerOf !== null}
          covered={editing !== null && editCovers}
          rise={arrival.rise}
          dropping={leaving}
          // Only a card the sheet has a footer FOR swaps its Mana Pool link out: the original, or any
          // card after a take, keeps the link rather than drawing nothing in its place.
          footer={sheetFooter && sheetFooter(card.oracleId, "row") !== null
            ? (layout, priced) => sheetFooter(card.oracleId, layout, priced)
            : null}
          backLabel={partnerOf ? (trail.at(-1)?.label ?? partnerOf.name) : backLabel}
          backKind={partnerOf ? cardSheetCopy.back.partnerKind : backKind}
          // Fits your decks' door, on a card with no sheet under it (stacked sheets R1, call 8): nothing
          // in a stacked card opens a further layer, and a stand-in's Take replaces the door anyway. A
          // card opened from a read's view is such a layer too: its own view would take the one slot and
          // lose the read the reader came back for.
          onFindDeck={sheetsBelow > 0 || (fitsViewFor !== null && fitsViewFor !== card.oracleId) ? null : fitsDoor(card)}
          fitsReading={fitsReading.has(card.oracleId)}
          view={fitsViewFor === card.oracleId && sheetsBelow === 0 ? {
            onBack: leaveView,
            node: (
              <FitsView
                card={card}
                onBack={leaveView}
                leaving={fitsLeaving}
                onOpenCard={(id) => selectPartner(id, swapToolsCopy.fits.pickerTitle)}
                memory={fitsMemory[card.oracleId] ?? EMPTY_MEMORY}
                setMemory={(update) => setFitsMemory((all) => ({ ...all, [card.oracleId]: update(all[card.oracleId] ?? EMPTY_MEMORY) }))}
                onReading={(on) => markReading(card.oracleId, on)}
              />
            ),
          } : null}
          // Inside the shell, and only on a card nothing is stacked on: a partner opened from a combo block or a card
          // over a sheet is not the reader's own row. A card a Shopping row opened keeps the slot for I got it (O2).
          onEditCopies={editOn && sheetsBelow === 0 && partnerOf === null && !shoppingSlot ? (printingId) => startEdit(card, printingId) : null}
          browsePrintings={browsePrintings}
          fitsOpen={fitsFor !== null || fitsViewFor === card.oracleId}
          // Only a card the door has something for: a door with nothing in it would still take its room
          // from the art.
          door={liveDoor ? (layout) => doorRender!(card.oracleId, layout) : null}
          // The receipt's one link slot (A11, READINESS O2): a Shopping row's `Bought this card?` wins it, because
          // I got it puts the copy in the collection and marks it bought; every other open draws Add to collection.
          receiptLink={liveReceiptLink}
          commanderBox={card && commanderBoxRender ? commanderBoxRender(card.oracleId) : null}
          // The combo block's partner name, through the same `load` that pages Prev/Next —
          // so a partner replaces the open card exactly as a sibling does, and the back
          // gesture returns to the card the reader started from. It arrives without the
          // Shopping door: the partner was reached from the combo block, not a Shopping row.
          onSelectCard={selectPartner}
          onPrev={pager.onPrev}
          onNext={pager.onNext}
          onPrevPeek={pager.onPrevPeek}
          onNextPeek={pager.onNextPeek}
          onAtStart={pager.onAtStart}
          onAtEnd={pager.onAtEnd}
          prevSibling={prevSibling}
          nextSibling={nextSibling}
          enterFrom={enterFrom}
          enterOffset={enterOffset}
          enterProgress={enterProgress}
          enterLeftFace={enterLeftFace}
          // Only a page carries the min snap (Prev, Next, a peek, a swipe): `enterFrom` is set for
          // those alone. A step back to a partner or any other remount opens at the teaser.
          startMinimized={minimized && enterFrom !== null}
          onMinimizedChange={setMinimized}
          openCombo={comboFor === card.oracleId}
          // A combo line opens its combo over this card: only on a card nothing is stacked on (stacked
          // sheets R1, call 8). A card over a sheet, or a partner, draws its lines with no press.
          onOpenCombo={sheetsBelow > 0 || partnerOf !== null ? null : (combo, shown) => openComboSheet(shown, combo)}
        />
      ) : null}
      {/* Before the third layer in the document, so a card opened from the picker paints over it:
          both are fixed at z-50, and the later one wins. */}
      {fitsFor ? <FitsPicker card={fitsFor} onClose={() => setFitsFor(null)} /> : null}
      {/* The same for a combo opened from the card's combo block: a partner's plate opens its card over it. */}
      {comboSheet ? (
        <CardComboSheet
          key={comboSheet.combo.variantId}
          card={comboSheet.card}
          combo={comboSheet.combo}
          inScope={(comboSheet.card.cardCombos?.inScope ?? false) && deckName !== null}
          deckId={deckPage ? deckId : null}
          onClose={closeComboSheet}
          onAddLanded={comboAddLanded}
          onAddSettled={comboAddSettled}
        />
      ) : null}
      {/* A card opened from a sheet that sits over a held card: the third layer (audit F16). */}
      {held && card ? (
        <CardModal
          // Paging must not carry the previous card's expanded printing region or its
          // optimistic art pick across — same reason the collection browser remounts.
          key={`top:${liveKey}`}
          card={card}
          deckId={deckId}
          deckPage={deckPage}
          deckName={deckName}
          deckHolds={(deckOracleIds ?? EMPTY_IDS).has(card.oracleId)}
          deckPrinting={deckPrintingFor(card.oracleId)}
          onProxyWrite={() => evict(card.oracleId)}
          onWishlistWrite={onWishlistWrite}
          openAtPrinting={openAtPrinting}
          onArtChange={(art, settled) => {
            // Dropped on both calls, re-read on the settled one alone: the optimistic call
            // precedes the write, so a read started there answers with the preference the
            // write has not replaced yet.
            evict(card.oracleId, { reread: settled });
            onArtChange?.(card.oracleId, art);
          }}
          position={paging ? index + 1 : 1}
          total={paging ? siblings.length : 1}
          onClose={dismiss}
          returnFocusRef={returnFocusRef}
          stacked
          dropped
          rise={arrival.rise}
          dropping={leaving}
          // Only a card the sheet has a footer FOR swaps its Mana Pool link out: the original, or any
          // card after a take, keeps the link rather than drawing nothing in its place.
          footer={sheetFooter && sheetFooter(card.oracleId, "row") !== null
            ? (layout, priced) => sheetFooter(card.oracleId, layout, priced)
            : null}
          backLabel={partnerOf ? (trail.at(-1)?.label ?? partnerOf.name) : backLabel}
          backKind={partnerOf ? cardSheetCopy.back.partnerKind : backKind}
          // The combo block's partner name, through the same `load` that pages Prev/Next —
          // so a partner replaces the open card exactly as a sibling does, and the back
          // gesture returns to the card the reader started from. It arrives without the
          // Shopping door: the partner was reached from the combo block, not a Shopping row.
          onSelectCard={selectPartner}
          onPrev={pager.onPrev}
          onNext={pager.onNext}
          onPrevPeek={pager.onPrevPeek}
          onNextPeek={pager.onNextPeek}
          onAtStart={pager.onAtStart}
          onAtEnd={pager.onAtEnd}
          prevSibling={prevSibling}
          nextSibling={nextSibling}
          enterFrom={enterFrom}
          enterOffset={enterOffset}
          enterProgress={enterProgress}
          enterLeftFace={enterLeftFace}
          // Only a page carries the min snap (Prev, Next, a peek, a swipe): `enterFrom` is set for
          // those alone. A step back to a partner or any other remount opens at the teaser.
          startMinimized={minimized && enterFrom !== null}
          onMinimizedChange={setMinimized}
          openCombo={comboFor === card.oracleId}
        />
      ) : null}
      {editing ? (
        <EditCopiesHost
          key={editing.n}
          card={editing.card}
          opener={editing.opener}
          onCover={coverEdit}
          onPrepare={prepareEdited}
          onRedraw={redrawEdited}
          onRefresh={refreshEdited}
          onGone={closeEdited}
          onDone={() => doneEditing(editing.n)}
        />
      ) : null}
     </ChangeDoorContext.Provider>
    </CardDetailContext.Provider>
    </CardDetailActionsContext.Provider>
  );
}
