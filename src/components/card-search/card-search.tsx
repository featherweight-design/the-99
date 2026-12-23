"use client";
// Card search, the shell's half (handoff `design_handoff_the99_card_search/`, R2; plan `2026-10-16-card-search.md`,
// PR C). Mounted by the shell beside every page. It owns what has to be there before anything is pressed: the sheet's frame and its field (so the field
// can take focus inside the icon's own tap, which is what raises the iOS keyboard in the same gesture, resolution
// 5), the query and its reads, recent cards, the polite live region, and the history handover to card details.
//
// What draws the results (the rows, the empty and failed states) and the card details provider the results open
// into load as one chunk on the reader's first intent (`SearchLayer`), so a page nobody searches from ships neither
// card details nor the copy those states reuse. Until it lands the field types and the bar runs.

import { captureClientError } from "../../lib/sentry/capture-client";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type KeyboardEvent,
  type RefObject,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { searchAllCardsAction, cardSignalsAction } from "../../app/card-search-actions";
import { clearRecent, pushRecent, readRecent, type RecentCard } from "../../lib/card-search/recent";
import type { CardSearchRow, CardSignals } from "../../lib/card-search/search";
import { isAddShortcut } from "../../lib/card-search/shortcut";
import { afterDialogsReleased, leaveDialogsForNavigation, stayInDialogs, useBackDismiss, useScrollLock, visibleFocusables } from "../../lib/a11y/dialog";
import { inertExemptProps, useInertWhileOpen } from "../../lib/a11y/inert-page";
import { captureToolEvent } from "../../lib/analytics/posthog";
import { askPicked, type SEARCH_OPENED_FROM } from "../../lib/analytics/tool-events";
import { askCopy, cardSearchCopy } from "../../lib/copy/card-search";
import type { DeckPick, ToolCardModel } from "../../lib/discovery/showcase";
import type { ToolId } from "../../lib/discovery/tools";
import { picksOf, toolHref } from "./ask-results";
import { OpenFailedToast } from "./open-failed-toast";
import { useAsk } from "./use-ask";
import { SearchField } from "../ui/text-field";
import { useOnlineStatus } from "../../lib/pwa/use-online-status";
import { sessionTokenRenewed } from "../../lib/session-token";
import { noteAppScroll } from "../../lib/ui/reveal";
import type { SiblingCard } from "../cards/card-detail-provider";
import { useVisualViewportFrame, VV_FRAME } from "../ui/visual-viewport";
import type { OpenCard, SearchLayerProps } from "./search-layer";
import { COVERED_WITH_MAIN } from "../shell/covered-layer";
import { useAddCards } from "../collection/add-cards-host";
import { useCollectionEditScope } from "../cards/collection-edit-scope";

/** A read starts this long after the last key, and only from this many characters (S3). */
export const SEARCH_DEBOUNCE_MS = 150;
export const SEARCH_MIN_CHARS = 2;

/**
 * Card search's clear ✕, restyled through `SearchField`'s `clearClassName` (the shared default, a ✕ in a
 * filled circle, stays as other surfaces' boards draw it). The board's `.clr` is a bare ✕: no fill, no
 * radius, `--fg-faint` (the default's), 13px; 32x32 on the phone, 28px wide on the desktop.
 */
export const CARD_SEARCH_CLEAR_PHONE = "h-8 w-8 rounded-none bg-transparent text-[13px]";
export const CARD_SEARCH_CLEAR_DESKTOP = "w-[28px] rounded-none bg-transparent text-[13px]";

const loadLayer = () => import("./search-layer");

const LISTBOX_ID = "card-search-list";

export type SearchPhase = "idle" | "searching" | "results" | "failed";
export type SearchAnchor = "rail" | "home";

type CardSearchContextValue = {
  /** Opens the search with the field focused, inside the caller's own press (the iOS keyboard needs that). */
  openSearch: (opener: HTMLElement | null, from: (typeof SEARCH_OPENED_FROM)[number]) => void;
  /** `openSearch` with a question already typed (Home's starters): one press, the answers drawn for it. */
  openSearchWith: (opener: HTMLElement | null, from: (typeof SEARCH_OPENED_FROM)[number], text: string) => void;
  /** Whose field hosts the desktop's answers: the rail's, or Home's panel (opened from `home_field` or `home_starter`). */
  anchor: SearchAnchor;
  /** The starters this reader sees (Y6), empty until read. Home's panel draws them at rest, so it asks for the read with `warmStarters`. */
  starters: string[];
  warmStarters: () => void;
  /** Starts the results' code downloading: a pointer or focus resting on the control is intent. */
  warmSearch: () => void;
  /** Closes the search; focus goes back to whatever opened it. */
  closeSearch: () => void;
  isOpen: boolean;
  /** A picked card is on its way up: the frame stays drawn (and inert) until the card is, so the page is never shown between. */
  veiled: boolean;
  /** The field's text as typed, and its setter (which also drops the return ring and a stale failure). */
  query: string;
  setQuery: (next: string) => void;
  phase: SearchPhase;
  /** The query is long enough to read (`SEARCH_MIN_CHARS`). */
  searching: boolean;
  online: boolean;
  /** What ↑ ↓ and ↵ move through: the results while searching, else the recent cards; nothing offline. */
  list: readonly CardSearchRow[];
  /** How many tool answers sit above `list` in the one listbox (Ask, D); they take the first places of `active`. */
  toolCount: number;
  /** Tools matched the question and none is drawn yet: their shapes stand in the box. */
  toolsComing: boolean;
  /** The keyboard's place in the tools then `list`, or -1. Option ids are `${listboxId}-${index}`. */
  active: number;
  /** A read is in flight, or its rows' code is: the 2px bar (S3). */
  busy: boolean;
  listboxId: string;
  /** The field. Exactly one frame is mounted, and its input takes this ref. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** The element the results are drawn into; the mounted frame hands it over. */
  placeBody: (el: HTMLDivElement | null) => void;
  /** A row's + can add here (the shell's Add cards host is mounted, and this is not the public card page). */
  canAdd: boolean;
  /** The field's keys: ↑ ↓ move, ↵ opens, ⌘↵ / Ctrl ↵ adds. */
  onFieldKey: (e: KeyboardEvent<HTMLInputElement>) => void;
  /** Escape: clears a query first, then closes. */
  escape: () => void;
  onClear: () => void;
  pick: (from: readonly CardSearchRow[], index: number) => void;
  retry: () => void;
};

const CardSearchContext = createContext<CardSearchContextValue | null>(null);

/** The search, or null where the shell mounted none (the switch off, or signed out). */
export function useCardSearch(): CardSearchContextValue | null {
  return useContext(CardSearchContext);
}

const NO_SIGNALS: CardSignals = { owned: 0, decks: [], wishlist: false };

export function CardSearchRoot({ userId, children }: { userId: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<SearchAnchor>("rail");
  const [startersWanted, setStartersWanted] = useState(false);
  const warmStarters = useCallback(() => setStartersWanted(true), []);
  // The results' chunk once it has arrived. Loaded by hand rather than through `next/dynamic`, so a load that fails
  // (offline before the first search) is retried on the next intent or when the connection comes back.
  const [Layer, setLayer] = useState<ComponentType<SearchLayerProps> | null>(null);
  const loadingLayer = useRef(false);
  const [recentsFailed, setRecentsFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState<SearchPhase>("idle");
  const [rows, setRows] = useState<CardSearchRow[]>([]);
  const [rowsFor, setRowsFor] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [recents, setRecents] = useState<RecentCard[]>([]);
  const [recentSignals, setRecentSignals] = useState<Record<string, CardSignals> | null>(null);
  const [moved, setActive] = useState(-1);
  const [returned, setReturned] = useState<string | null>(null);
  // The card a row's + just saved copies of: while its row holds the return ring, its count reads in --success (C6, C-D3).
  const [addedTo, setAddedTo] = useState<string | null>(null);
  // Bumped when a sheet saved: the recents' signals are read again in place, keeping the rows drawn meanwhile (O6).
  const [signalsAttempt, setSignalsAttempt] = useState(0);
  const [veiled, setVeiled] = useState(false);
  const veilRef = useRef<HTMLDivElement>(null);
  const [handover, setHandover] = useState<{ oracleId: string; siblings: SiblingCard[]; art: string | null; opener: HTMLElement | null } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // The tool whose page is loading (R12 Q20), and the one whose page did not arrive (its toast).
  const [opening, setOpening] = useState<{ id: ToolId; name: string; deck?: string } | null>(null);
  // The answer whose decks the reader is choosing between (R12 Q21): the picker takes the answers' place in the box.
  const [picking, setPicking] = useState<ToolCardModel | null>(null);
  const [openFailed, setOpenFailed] = useState<string | null>(null);
  const [bodyEl, setBodyEl] = useState<HTMLDivElement | null>(null);
  const online = useOnlineStatus();
  const desktop = useDesktop();
  const pathname = usePathname();

  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  // Set when an open stalled: the push is still pending, and if it lands late the search closes over a route that moved.
  const stalledRef = useRef(false);
  const pressedRef = useRef(false);
  const openCardRef = useRef<OpenCard | null>(null);
  const savedScroll = useRef(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const placeBody = useCallback((el: HTMLDivElement | null) => {
    bodyRef.current = el;
    setBodyEl(el);
  }, []);
  const seq = useRef(0);

  const trimmed = query.trim();
  const searching = trimmed.length >= SEARCH_MIN_CHARS;

  const warmSearch = useCallback(() => {
    if (loadingLayer.current) return;
    loadingLayer.current = true;
    loadLayer()
      .then((m) => setLayer(() => m.SearchLayer))
      .catch((e) => {
        captureClientError("search.layer-load", e);
        loadingLayer.current = false;
      });
  }, []);

  const openSearch = useCallback(
    (opener: HTMLElement | null, from: (typeof SEARCH_OPENED_FROM)[number]) => {
      captureToolEvent("search_opened", { from });
      openerRef.current = opener;
      setReturned(null);
      warmSearch();
      // Drawn in this press, then focused in it: a focus after an await or an effect leaves the keyboard down on iOS.
      // Home's field hosts the desktop's answers only when it opened them; every other way in is the rail's.
      flushSync(() => {
        setAnchor(desktop && from.startsWith("home_") ? "home" : "rail");
        setOpen(true);
      });
      inputRef.current?.focus();
      setRecents(readRecent(userId));
      setRecentSignals(null);
      setRecentsFailed(false);
      // An ordinary open reads the standing query again: copies, decks or wishes may have moved since.
      setAttempt((n) => n + 1);
    },
    [userId, warmSearch, desktop],
  );

  // Back online with the sheet up and the results' code still missing: fetch it now.
  useEffect(() => {
    if (open && online && Layer === null) warmSearch();
  }, [open, online, Layer, warmSearch]);

  const close = useCallback(() => {
    setOpen(false);
    setAnchor("rail");
    setActive(-1);
    // Leaving the search (Close, Escape, Back) empties the field: it opens fresh next time. A picked card does not come
    // through here, so the search comes back as it was when the card is dismissed.
    setQuery("");
    setReturned(null);
    setPhase("idle");
    // Closing while a tool opens (Esc, ✕) leaves the page to arrive: a push cannot be taken back.
    setOpening(null);
    setPicking(null);
    pressedRef.current = false;
    openerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!opening) pressedRef.current = false;
  }, [opening]);

  // A page that has not committed in eight seconds is a failed press: the row comes back to rest and the toast says so.
  useEffect(() => {
    if (!opening) return;
    const t = setTimeout(() => {
      setOpening(null);
      stayInDialogs();
      stalledRef.current = true;
      pressedRef.current = false;
      setOpenFailed(askCopy.openFailed(opening.name));
    }, OPEN_STALL_MS);
    return () => clearTimeout(t);
  }, [opening]);

  // The desktop's dropdown is not modal, and the page behind it keeps its scroll.
  // Held through the veil too: the page behind a picked card must not scroll under the frame that is still up.
  useScrollLock((open || veiled) && !desktop);
  // One history entry while the sheet is up, so Back closes it in one press (resolution 3).
  useBackDismiss(open, close);

  // The recents' signals, read fresh on each open (README call 5). Offline the list is hidden, so nothing is asked.
  useEffect(() => {
    if (!open || !online || recentSignals !== null || recentsFailed) return;
    if (recents.length === 0) return;
    let live = true;
    sessionTokenRenewed()
      .then(() => (live ? cardSignalsAction(recents.map((r) => r.oracleId)) : null))
      .then((s) => live && s && setRecentSignals(s))
      // A failure is its own state (S6 with Try again), never a list of cards drawn as not owned.
      .catch((e) => {
        if (!live) return;
        captureClientError("search.recents", e);
        setRecentsFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, online, recents, recentSignals, recentsFailed]);

  // Back from a sheet that saved (O6): the recents' signals again, the old ones drawn until the new arrive. A failure
  // keeps them: they were read once already, and a later open reads them afresh.
  useEffect(() => {
    if (signalsAttempt === 0 || !online || recents.length === 0) return;
    let live = true;
    sessionTokenRenewed()
      .then(() => (live ? cardSignalsAction(recents.map((r) => r.oracleId)) : null))
      .then((s) => live && s && setRecentSignals(s))
      .catch((e) => {
        if (live) captureClientError("search.recents-refresh", e);
      });
    return () => {
      live = false;
    };
    // On the bump only: an open reads them through the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalsAttempt]);

  // The read: 150ms after the last key, from two characters, never offline (S7 re-runs it on `online`).
  useEffect(() => {
    if (!searching) {
      // Abandons a read still in flight; what is drawn follows `searching`, not the phase.
      seq.current += 1;
      return;
    }
    if (!online) return;
    const n = ++seq.current;
    const timer = window.setTimeout(() => {
      setPhase("searching");
      sessionTokenRenewed()
        .then(() => (n === seq.current ? searchAllCardsAction(trimmed) : null))
        .then((found) => {
          if (n !== seq.current || found === null) return;
          setRows(found);
          setRowsFor(trimmed);
          setActive(-1);
          setPhase("results");
        })
        .catch((e) => {
          if (n !== seq.current) return;
          captureClientError("search.query", e);
          setPhase("failed");
          // S6 is drawn with the keyboard down, Try again in reach.
          lowerKeyboard(inputRef.current);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [trimmed, searching, online, attempt]);

  const recentRows = useMemo<CardSearchRow[]>(
    () => (recentSignals === null ? [] : recents.map((r) => ({ ...r, ...(recentSignals[r.oracleId] ?? NO_SIGNALS) }))),
    [recents, recentSignals],
  );
  // What ↑ ↓ and ↵ move through: the results while searching, else the recent cards; nothing offline.
  // Only rows that are drawn: none before their chunk has arrived, none behind a failure panel.
  const list = !online || Layer === null ? [] : searching ? (phase === "failed" ? [] : rows) : recentsFailed ? [] : recentRows;
  // D2: on the desktop the dropdown opens on recents with the first one active, so ↵ opens it and the arrows move from
  // there. The phone keeps none: nothing on a touch sheet is keyboard-active.
  const active = moved === -1 && desktop && !searching && list.length > 0 ? 0 : moved;
  // Ask (D): the tools a typed question answers sit above the cards, and ↑ ↓ walk both as one list: the tools take the
  // first places, so a card's place is `active - toolCount`.
  const ask = useAsk({ open: open || startersWanted, online, query: trimmed, searching });
  // Tools count only while they are drawn: not for a stale list (the layer keeps the old rows under the bar), a failed read or no query.
  const toolCount = Layer === null || !online || phase === "failed" || !searching || rowsFor !== trimmed ? 0 : ask.tools.length;
  // Tools matched and still on the way: their shapes are drawn, with the foot line they land over, so the box holds its height.
  const toolsComing = toolCount === 0 && Layer !== null && online && searching && phase !== "failed" && list.length === 0 && ask.ids.length > 0;
  // A highlighted card must not slide under the tools when they arrive after the cards.
  const [toolsSeen, setToolsSeen] = useState(0);
  if (toolsSeen !== toolCount) {
    setToolsSeen(toolCount);
    setActive(-1);
  }
  // The shape of each settled query, once (never its text): the tools that answered, whether card names matched, how many words.
  const askSettled = open && searching && online && phase === "results" && rowsFor === trimmed && ask.words > 0 && ask.tools.length === ask.ids.length;
  const askReported = useRef("");
  useEffect(() => {
    if (!askSettled) return;
    if (askReported.current === trimmed) return;
    askReported.current = trimmed;
    const n = ask.words;
    const words = n >= 3 ? "3+" : (String(n) as "1" | "2");
    const count = String(Math.min(ask.ids.length, 3)) as "0" | "1" | "2" | "3";
    const cards = rows.length > 0 ? "some" : "none";
    captureToolEvent("ask_result", { count, first: ask.ids[0] ?? "none", cards, words });
    if (n >= 2 && ask.ids.length === 0 && rows.length === 0) captureToolEvent("ask_miss", { words });
  }, [askSettled, trimmed, ask.ids, ask.words, rows.length]);

  const pick = useCallback(
    (from: readonly CardSearchRow[], index: number) => {
      const card = from[index];
      if (!card) return;
      // Under a navigation's screen the results' host is inert with <main> (`COVERED_WITH_MAIN`), but the field above
      // it is live: its ↵ (and the phone's ↓ then ↵) must not open a card the reader cannot see. Typing and Close stay.
      if (bodyRef.current?.closest("[inert]")) return;
      // While a tool's page opens the list stays at full ink and pressable (S4), so a card press waits for it.
      if (opening) return;
      setRecents(pushRecent(userId, card));
      // The card joins the recents with the signals its row already holds, so it is not drawn as not owned later.
      setRecentSignals((s) => (s ? { ...s, [card.oracleId]: { owned: card.owned, decks: card.decks, wishlist: card.wishlist } } : s));
      savedScroll.current = bodyRef.current?.scrollTop ?? 0;
      setReturned(card.oracleId);
      setAddedTo(null);
      setActive(-1);
      setHandover({
        oracleId: card.oracleId,
        siblings: from.map((r) => ({ oracleId: r.oracleId, name: r.name, imageUri: r.imageUri })),
        art: card.imageUri,
        // The row is the card's opener, so the card's own close puts focus back on it (H3).
        opener: bodyRef.current?.querySelector<HTMLElement>(`[data-card-search-row="${CSS.escape(card.oracleId)}"]`) ?? null,
      });
      setVeiled(true);
      setOpen(false);
    },
    [userId, opening],
  );

  // The handover: the card opens only once the search's own entry has left the history, so it pushes its own in
  // the search's place and never stands on top of it (resolution 3).
  useEffect(() => {
    if (!handover) return;
    return afterDialogsReleased(() => {
      openCardRef.current?.(handover.oracleId, handover.siblings, handover.art, handover.opener);
      setHandover(null);
    });
  }, [handover]);

  // The reader closed the card: the search comes back as it was, the keyboard down and the field unfocused, with
  // the ring on the row that opened it (H3).
  // At md and up the desktop's frame is drawn (PR D), so the search comes back there too (D8).
  const onCardDismissed = useCallback(() => {
    setVeiled(false);
    setOpen(true);
  }, []);

  // The card is drawn: the veil lifts. A read that hangs does not hold the page back for ever.
  const onCardShown = useCallback(() => setVeiled(false), []);
  useEffect(() => {
    if (!veiled) return;
    veilRef.current?.focus({ preventScroll: true });
    const t = window.setTimeout(() => setVeiled(false), VEIL_MAX_MS);
    return () => window.clearTimeout(t);
  }, [veiled]);

  // Add several cards (add a card from anywhere C2): the search closes under the shell's Add cards sheet and comes back
  // as it was once the sheet closes, as it does for a card (C6, C-D3). The frame stays veiled until the sheet is drawn,
  // so the page is never shown between; focus comes back to the row that opened it.
  // Not on the public card page, signed in or not (READINESS E6): the row is not drawn there.
  const addInScope = useCollectionEditScope();
  const addCards = useAddCards();
  const addReturn = useRef(false);
  // O6: the results are read once per query, so a sheet that saved has the standing query read again (the rows stay
  // drawn under the bar meanwhile) and the recents' signals with it.
  const rereadAfterSave = useCallback(() => {
    setAttempt((n) => n + 1);
    setSignalsAttempt((n) => n + 1);
  }, []);
  const addSeveral = useCallback(() => {
    if (!addCards) return;
    // As a pick: under a navigation's screen the results' host is inert, and nothing in it opens.
    if (bodyRef.current?.closest("[inert]")) return;
    if (opening) return;
    savedScroll.current = bodyRef.current?.scrollTop ?? 0;
    setReturned(null);
    // As a pick and a +: a count lit by an earlier + does not outlive the press that leaves it.
    setAddedTo(null);
    setActive(-1);
    setVeiled(true);
    setOpen(false);
    addCards({
      onOpened: () => setVeiled(false),
      onClosed: ({ saved }) => {
        addReturn.current = true;
        if (saved) rereadAfterSave();
        setVeiled(false);
        setOpen(true);
      },
    });
  }, [addCards, rereadAfterSave, opening]);

  // A row's + (add a card from anywhere C3 to C6, C-D2, C-D3; READINESS O4, O6): the search closes under the shell's
  // Add cards sheet, opened with that card on the list and its printing step open, and comes back as it was once the
  // sheet closes: query and scroll kept, focus and the return ring (H3) on the row. A save reads the rows again, so the
  // row says ×1 owned. ⌘↵ / Ctrl ↵ is the same add for the keyboard and assistive tech (the + is a pointer target).
  const addCard = useCallback(
    (from: readonly CardSearchRow[], index: number) => {
      const card = from[index];
      if (!card || !addCards) return;
      if (bodyRef.current?.closest("[inert]")) return;
      if (opening) return;
      savedScroll.current = bodyRef.current?.scrollTop ?? 0;
      setReturned(card.oracleId);
      setAddedTo(null);
      setActive(-1);
      setVeiled(true);
      setOpen(false);
      addCards({
        initialCard: { oracleId: card.oracleId, name: card.name, imageUri: card.imageUri },
        onOpened: () => setVeiled(false),
        onClosed: ({ saved }) => {
          if (saved) {
            setAddedTo(card.oracleId);
            rereadAfterSave();
          }
          setVeiled(false);
          setOpen(true);
        },
      });
    },
    [addCards, rereadAfterSave, opening],
  );
  const canAdd = addCards !== null && addInScope;
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!open || !addReturn.current || !body) return;
    addReturn.current = false;
    body.scrollTop = savedScroll.current;
    body.querySelector<HTMLElement>("[data-card-search-add-several]")?.focus({ preventScroll: true });
  }, [open]);

  // The card's read failed, so no card came up: the search comes back with the failure and Try again (S6).
  const onCardFailed = useCallback(() => {
    if (searching) setPhase("failed");
    else setRecentsFailed(true);
    setVeiled(false);
    setOpen(true);
  }, [searching]);

  // The keyboard's place stays in view: `aria-activedescendant` moves no scroll of its own.
  useEffect(() => {
    if (!open || active < 0) return;
    noteAppScroll();
    bodyRef.current?.querySelector(`#${CSS.escape(`${LISTBOX_ID}-${active}`)}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!open || returned === null || !body) return;
    body.scrollTop = savedScroll.current;
    // The row that opened the card; after a failed read there is no row, and focus goes to Try again instead.
    const target =
      body.querySelector<HTMLElement>(`[data-card-search-row="${CSS.escape(returned)}"]`) ??
      body.querySelector<HTMLElement>("[data-card-search-retry]") ??
      // Neither (the opening row was replaced by a newer search while the card was up): the sheet itself.
      inputRef.current?.closest<HTMLElement>("[data-card-search-sheet]");
    target?.focus({ preventScroll: true });
  }, [open, returned]);

  // A navigation takes the sheet with it; the card it opened is closed by the layer (never as a dismissal).
  const [shownOn, setShownOn] = useState(pathname);
  if (shownOn !== pathname) {
    setShownOn(pathname);
    setOpen(false);
    setVeiled(false);
    setQuery("");
    setReturned(null);
    setActive(-1);
    setPhase("idle");
    setOpening(null);
    setPicking(null);
  }
  // A stalled push that lands late: the search's entry stays under the new route, as for any navigation (no `back()`).
  useEffect(() => {
    if (!stalledRef.current) return;
    stalledRef.current = false;
    leaveDialogsForNavigation();
  }, [pathname]);

  const onClear = useCallback(() => {
    clearRecent(userId);
    setRecents([]);
    setActive(-1);
    inputRef.current?.focus();
  }, [userId]);

  const router = useRouter();
  const land = useCallback(
    (tool: ToolCardModel, index: number, href: string, deck?: DeckPick, place?: number) => {
      if (opening || pressedRef.current || bodyRef.current?.closest("[inert]")) return;
      pressedRef.current = true;
      stalledRef.current = false;
      captureToolEvent("ask_tool_pressed", {
        tool: tool.id,
        from: !desktop ? "phone_sheet" : anchor === "home" ? "home_inline" : "desktop",
        rank: String(Math.min(index + 1, 3)) as "1" | "2" | "3",
        picked: place === undefined ? "none" : askPicked(place),
      });
      if (tool.id === "find-a-deck") captureToolEvent("find_a_deck_opened", { from: "ask" });
      // The search's Back entry stays under the new route. Without this its release reads "closed some other way" before
      // the route has moved, and its `history.back()` cancels the push (a press that only closed).
      leaveDialogsForNavigation();
      if (new URL(href, window.location.href).pathname === window.location.pathname) {
        // Same page (Wishlist from the wishlist, a deck tool from that deck): no pathname change will ever close the
        // search, so it closes now and the page updates under it (R12-C1).
        close();
      } else {
        // Held up in the Opening state until the page commits; the pathname change below is what closes it.
        setOpening({ id: tool.id, name: tool.copy.name, deck: deck?.id });
        setAnnouncement(askCopy.opening(tool.copy.name));
        // The options go inert, so focus would drop to the page: it stays in the field, where Esc still closes.
        inputRef.current?.focus({ preventScroll: true });
      }
      router.push(href);
    },
    [close, router, desktop, anchor, opening],
  );

  // A press on a tool's answer: it lands where the answer says (the tool's page or deck, or New deck), and the search
  // closes. Counted by the tool and its place in the answers, never the words typed. A tool several decks can use opens
  // the picker first (R12 Q21); one deck, or none, goes straight.
  const pressTool = useCallback(
    (tool: ToolCardModel, index: number) => {
      if (opening || pressedRef.current || bodyRef.current?.closest("[inert]")) return;
      const picks = picksOf(tool);
      if (picks) {
        setPicking(tool);
        setActive(0);
        setAnnouncement(askCopy.pick.line(picks.length));
        inputRef.current?.focus({ preventScroll: true });
        return;
      }
      land(tool, index, toolHref(tool));
    },
    [land, opening],
  );
  const pressDeck = useCallback(
    (tool: ToolCardModel, deck: DeckPick, place: number) => land(tool, Math.max(0, ask.tools.findIndex((t) => t.id === tool.id)), deck.href, deck, place),
    [land, ask.tools],
  );
  // Back to the answers, the keyboard's place on the answer it left.
  const pickBack = useCallback(() => {
    if (opening) return;
    setActive(picking ? Math.max(0, ask.tools.findIndex((t) => t.id === picking.id)) : -1);
    setPicking(null);
    inputRef.current?.focus({ preventScroll: true });
  }, [opening, picking, ask.tools]);

  const onFieldKey = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing || opening) return;
      const picks = picking ? picksOf(picking) : null;
      if (picking && picks) {
        // The picker has the keys: the field stays focused and its `active` walks the decks. Backspace is Back here.
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          setActive(e.key === "ArrowDown" ? (active + 1) % picks.length : active <= 0 ? picks.length - 1 : active - 1);
        } else if (e.key === "Enter" && active >= 0) {
          e.preventDefault();
          const deck = picks[active];
          if (deck && !e.repeat) pressDeck(picking, deck, active);
        } else if (e.key === "Backspace" && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          pickBack();
        }
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const total = toolCount + list.length;
        if (total === 0) return;
        e.preventDefault();
        setActive(e.key === "ArrowDown" ? (active + 1) % total : active <= 0 ? total - 1 : active - 1);
      } else if (e.key === "Enter" && active >= 0) {
        e.preventDefault();
        if (active < toolCount) {
          const tool = ask.tools[active];
          if (tool && !e.repeat) pressTool(tool, active);
        } else if (canAdd && isAddShortcut(e)) {
          // A held ⌘↵ adds once: its repeats would land on the veil, or on a second ask the host drops.
          if (!e.repeat) addCard(list, active - toolCount);
        } else pick(list, active - toolCount);
      }
    },
    [list, active, pick, canAdd, addCard, toolCount, ask.tools, pressTool, opening, picking, pressDeck, pickBack],
  );

  // Escape clears a query first, then closes (README call 7).
  const escape = useCallback(() => {
    if (query.length > 0 && !opening) {
      setPicking(null);
      setQuery("");
      setActive(-1);
      inputRef.current?.focus();
    } else close();
  }, [query, opening, close]);

  const changeQuery = useCallback((next: string) => {
    // The field holds still while a tool opens: a new query would swap the answers under the pressed row.
    if (opening) return;
    setPicking(null);
    setQuery(next);
    setReturned(null);
    // The list under the keys changes with the query (results, then recents), so no old place in it carries over.
    setActive(-1);
    // A new query is a new attempt: the failure belonged to the last one.
    setPhase((p) => (p === "failed" ? "idle" : p));
  }, [opening]);

  // A starter types its question into the field, so the answers below are the ones a typed question gets.
  const onStarter = useCallback(
    (q: string) => {
      changeQuery(q);
      inputRef.current?.focus();
    },
    [changeQuery],
  );

  const openSearchWith = useCallback(
    (opener: HTMLElement | null, from: (typeof SEARCH_OPENED_FROM)[number], text: string) => {
      openSearch(opener, from);
      changeQuery(text);
    },
    [openSearch, changeQuery],
  );

  const retry = useCallback(() => {
    if (searching) setAttempt((n) => n + 1);
    else setRecentsFailed(false);
  }, [searching]);
  // The bar runs for a read in flight and for a pressed tool's page loading (R12 Q20).
  const busy = open && ((searching && online && (phase === "searching" || Layer === null)) || opening !== null);

  const value = useMemo<CardSearchContextValue>(
    () => ({
      openSearch,
      openSearchWith,
      anchor,
      starters: ask.starters,
      warmStarters,
      warmSearch,
      closeSearch: close,
      isOpen: open,
      veiled,
      query,
      setQuery: changeQuery,
      phase,
      searching,
      online,
      list,
      toolCount,
      toolsComing,
      active,
      busy,
      listboxId: LISTBOX_ID,
      canAdd,
      inputRef,
      placeBody,
      onFieldKey,
      escape,
      onClear,
      pick,
      retry,
    }),
    [openSearch, openSearchWith, anchor, ask.starters, warmStarters, warmSearch, close, open, veiled, query, changeQuery, phase, searching, online, list, toolCount, toolsComing, active, busy, canAdd, placeBody, onFieldKey, escape, onClear, pick, retry],
  );

  const layerProps: SearchLayerProps = {
    bodyEl,
    query: trimmed,
    searching,
    phase,
    rows,
    rowsFor,
    recentRows,
    recentsHeld: recents.length > 0,
    online,
    active,
    returned,
    listboxId: LISTBOX_ID,
    onPick: pick,
    onClear,
    onRetry: retry,
    onAnnounce: setAnnouncement,
    onCardDismissed,
    onCardFailed,
    onCardShown,
    recentsFailed,
    open,
    openCardRef,
    ask: { ids: ask.ids, tools: ask.tools, starters: ask.starters, onStarter, onPressTool: pressTool, opening: opening?.id ?? null, picking, openingDeck: opening?.deck ?? null, onPickBack: pickBack, onPickDeck: pressDeck, onNavigate: close },
    onAddSeveral: canAdd ? addSeveral : null,
    onAdd: canAdd ? addCard : null,
    addedTo,
  };

  return (
    <CardSearchContext.Provider value={value}>
      {children}
      {/* While a picked card is on its way up the frame is inert, which takes it out of hit testing: this wrapper keeps
      the page underneath from taking a press. No role, so the history handover and the swap receipt see no dialog. */}
      {veiled ? (
        <div
          ref={veilRef}
          {...inertExemptProps}
          aria-hidden
          data-card-search-veil=""
          // Keyboard focus waits here too (the frame it left is inert), and Tab goes nowhere: the arriving card
          // dialog takes focus itself, so this holds the page back for exactly as long as the veil stands.
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Tab") e.preventDefault();
          }}
          className="fixed inset-0 z-[41] outline-none"
        />
      ) : null}
      {/* The phone's sheet. At md and up the desktop draws its own field from the same context (PR D), handing it
          `inputRef` and `placeBody`; one frame is mounted at a time, so the results have one host. */}
      {desktop ? null : <PhoneFrame />}
      {/* Always mounted, so the first announcement is heard (README call 7). */}
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {Layer ? <Layer {...layerProps} /> : null}
      {openFailed ? <OpenFailedToast key={openFailed} text={openFailed} onDone={() => setOpenFailed(null)} /> : null}
    </CardSearchContext.Provider>
  );
}

/** The phone's full-screen sheet (S1 to S7's frame): the field row, the bar, and the host the results draw into. */
function PhoneFrame() {
  const { isOpen, veiled, query, setQuery, list, toolCount, active, listboxId, onFieldKey, closeSearch, busy, placeBody, escape, inputRef, online } =
    useContext(CardSearchContext)!;
  const sheetRef = useRef<HTMLDivElement>(null);
  // The page behind the open phone sheet is inert (the veil, a later sibling, is exempt); the sheet itself is the host.
  const inertRef = useInertWhileOpen(isOpen);
  const mergedRef = useCallback(
    (el: HTMLDivElement | null) => {
      sheetRef.current = el;
      inertRef(el);
    },
    [inertRef],
  );
  // The field is up with the keyboard whenever the sheet is: the sheet is the visible window, so the results end at
  // the keyboard instead of running under it (ui/visual-viewport.ts).
  const visible = useVisualViewportFrame(isOpen || veiled);

  // A resize across md swaps this frame for the other while search is open: the old field unmounts, focus falls to the
  // body, and the new frame's Escape and Tab never hear a key. Put it back in the field the new frame mounts.
  useEffect(() => {
    if (!isOpen) return;
    const at = document.activeElement;
    if (!at || at === document.body) inputRef.current?.focus();
    // On mount only: a frame that mounts open is one the resize just swapped in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Native listeners on the sheet itself: the results are a portal owned by the layer, so their React events bubble
  // through the layer and never reach this frame, while the DOM's own events do.
  const escapeRef = useRef(escape);
  useEffect(() => {
    escapeRef.current = escape;
  }, [escape]);
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        if (e.isComposing) return;
        e.preventDefault();
        escapeRef.current();
        return;
      }
      if (e.key !== "Tab" || !sheet) return;
      // A modal: Tab wraps inside it rather than walking into the page underneath.
      const focusables = visibleFocusables(sheet);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const at = focusables.indexOf(document.activeElement as HTMLElement);
      // Focus on something outside the tab stops (the row a card returned it to): step into them from there.
      if (at === -1) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && at === 0) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === focusables.length - 1) {
        e.preventDefault();
        first.focus();
      }
    }
    // Dragging the list lowers the keyboard (S4b): the field gives up focus, the query stays.
    function onTouchMove() {
      if (document.activeElement === inputRef.current) lowerKeyboard(inputRef.current);
    }
    sheet.addEventListener("keydown", onKey);
    sheet.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      sheet.removeEventListener("keydown", onKey);
      sheet.removeEventListener("touchmove", onTouchMove);
    };
  }, [inputRef]);

  return (
    <div
      ref={mergedRef}
      // A dialog only while it is up: a closed one still matches `[role="dialog"]`, and the swap receipt waits for
      // none to exist before it focuses Undo. The field stays mounted either way, for the synchronous focus.
      role={isOpen ? "dialog" : undefined}
      aria-modal={isOpen ? "true" : undefined}
      aria-labelledby="card-search-heading"
      data-card-search-sheet=""
      // Focusable itself, so lowering the keyboard keeps focus (and Escape, and Tab) inside the sheet.
      tabIndex={-1}
      hidden={!isOpen && !veiled}
      inert={!isOpen && veiled}
      style={visible}
      // The ::before is the whole layout viewport in the page colour, behind the sheet's content: the frame follows the visual
      // viewport, which lags the keyboard and pans with it, and where it stops short the page underneath (its own search bar
      // included) would show (walkthrough 4.2).
      className={`fixed inset-0 ${VV_FRAME} z-40 flex flex-col bg-[color:var(--bg)] outline-none before:fixed before:inset-0 before:-z-10 before:bg-[color:var(--bg)] before:content-[''] md:hidden`}
    >
      <h2 id="card-search-heading" className="sr-only">
        {cardSearchCopy.label}
      </h2>
      <div className="flex items-center gap-[6px] border-b border-b-[color:var(--border)] py-3 pr-2 pl-[14px] pt-[14px]">
        {/* The app's one search field (`SearchField`): its ✕, its focus on the box, WebKit's own ✕ hidden.
            The board's ✕ is bare (`.clr`): 32x32, `--fg-faint`, 13px, no filled circle. */}
        <SearchField
          ref={inputRef}
          containerClassName="h-11 min-w-0 flex-1 rounded-[10px] border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] pr-[6px] pl-[13px]"
          className="text-[16px] whitespace-nowrap"
          leading={
            <span className="flex-none text-[color:var(--fg-muted)]">
              <SearchGlyph size={18} />
            </span>
          }
          role="combobox"
          aria-expanded={list.length + toolCount > 0}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listboxId}-${active}` : undefined}
          aria-label={askCopy.placeholder}
          placeholder={askCopy.placeholder}
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onFieldKey}
          onClear={() => setQuery("")}
          clearClassName={CARD_SEARCH_CLEAR_PHONE}
        />
        <button
          type="button"
          aria-label={cardSearchCopy.closeAria}
          onClick={closeSearch}
          className="flex h-11 w-11 flex-none items-center justify-center text-[16px] text-[color:var(--fg-muted)]"
        >
          ✕
        </button>
      </div>
      {busy ? <SearchProgress /> : null}
      {/* Offline is drawn here, not in the results' chunk, which may not have arrived (S7). */}
      {online ? null : <SearchOffline />}
      {/* The results' host (`SearchLayer` portals into it), outside <main>: inert with it under a navigation's screen
          (`COVERED_WITH_MAIN`). On the host, not the sheet, whose own `inert` React owns while veiled. */}
      <div
        ref={placeBody}
        {...{ [COVERED_WITH_MAIN]: "" }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]"
      />
    </div>
  );
}

/**
 * Lowers the keyboard by moving focus off the field onto the sheet around it, never onto the page: a bare blur
 * leaves focus on `body`, where the sheet's Escape and Tab never see a key.
 */
function lowerKeyboard(input: HTMLInputElement | null) {
  const sheet = input?.closest<HTMLElement>("[data-card-search-sheet]");
  if (sheet) sheet.focus({ preventScroll: true });
  else input?.blur();
}

/** S7: offline, for either frame. The field still types, and the read runs by itself once back online. */
export function SearchOffline() {
  return (
    <div className="mx-4 mt-[18px] flex flex-col gap-2 rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] p-[18px]">
      <p className="flex items-center gap-2 text-[15.5px] font-semibold text-[color:var(--fg)]">
        <span aria-hidden className="h-2 w-2 flex-none rounded-full bg-[color:var(--warning)]" />
        {cardSearchCopy.offline.title}
      </p>
      <p className="text-[14px] leading-[1.6] text-[color:var(--fg-muted)]">{cardSearchCopy.offline.body}</p>
    </div>
  );
}

/** The 2px bar while a read is in flight (S3), for either frame. */
export function SearchProgress() {
  return (
    <div className="h-[2px] overflow-hidden bg-[color:var(--border)]" aria-hidden>
      <div className="anim-creep h-full bg-[color:var(--accent)]" />
    </div>
  );
}

/** The longest the frame stays drawn for a card that has not come up. */
const VEIL_MAX_MS = 4000;
/** The longest a pressed tool's row stays in its Opening state before the press counts as failed (R12 Q20). */
const OPEN_STALL_MS = 8000;

const DESKTOP_QUERY = "(min-width: 768px)";
function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia?.(DESKTOP_QUERY);
  mq?.addEventListener("change", onChange);
  return () => mq?.removeEventListener("change", onChange);
}
/** Whether the desktop's frame is the one drawn (`md`). The server, and the first render, say no. */
function useDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia?.(DESKTOP_QUERY).matches ?? false,
    () => false,
  );
}

export function SearchGlyph({ size, stroke = 1.6 }: { size: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" aria-hidden>
      <circle cx="8.6" cy="8.6" r="5.6" />
      <path d="M12.8 12.8 17 17" />
    </svg>
  );
}

/** The phone header's icon, left of the account button (HP1); `--fg` on `--elevated` while the sheet is up (DP4). */
export function CardSearchIcon() {
  const search = useCardSearch();
  if (!search) return null;
  return (
    <button
      type="button"
      aria-label={cardSearchCopy.label}
      aria-haspopup="dialog"
      aria-expanded={search.isOpen}
      onPointerDown={search.warmSearch}
      onFocus={search.warmSearch}
      onClick={(e) => search.openSearch(e.currentTarget, "header")}
      className={`mr-[2px] flex h-11 w-11 flex-none items-center justify-center rounded-[12px] ${
        search.isOpen ? "bg-[color:var(--elevated)] text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]"
      }`}
    >
      <SearchGlyph size={20} />
    </button>
  );
}
