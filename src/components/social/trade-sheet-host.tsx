"use client";
// The trade sheet away from a friend's Spares tab (handoff `design_handoff_the99_friend_trades`, MakeTrade A1 to A3 and
// Lists L1/RH): Friends and Home mount one host, and a press anywhere under it opens the sheet over the page it is on, at
// the press (Hugh, 2026-12-24). The friend's spares, prices and cap are read behind it (`openTradeSheetAction`), since
// neither page reads them for every friend: a trade draws without them, and the picker draws its shapes until they land. A
// friend's data already read this session draws at once and is read again. One sheet at a time; a read that fails with the
// picker waiting on it closes the sheet with the toast (and reopens the spares sheet it came from, if any).
import { createContext, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { openTradeSheetAction } from "../../app/friends/trade-actions";
import { tradeCopy as t } from "../../lib/copy/trades";
import { personAttrs, type ThirdPartyName } from "../../lib/person-name";
import { captureClientError } from "../../lib/sentry/capture-client";
import type { FeedView } from "../../lib/feed/home";
import type { OtherSide } from "../../lib/social/spare-requests";
import type { TradePrices, TradeSheetData, YesCard } from "../../lib/social/trade-reads";
import { useSpareToast } from "./spare-answer";
import { TradeConfirmHost } from "./trade-confirm";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { TradeSheet, type TradeOpen } from "./trade-sheet";
import { tradeHref, type TradeFrom } from "../../lib/social/trade-from";
import { leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { tradeSheetKey } from "../../lib/social/trade-session";
import { dropReads, keptRead, readAgain } from "../../lib/session/session-reads";

/**
 * A sheet opened from a deck's or All shopping's spares sheet (FromDeck D2 to D4): `back` reopens that sheet (the trade
 * sheet closes first, so the two never stack), and `from` sends the receipt's Open the trade to the friend's Spares tab,
 * whose head names the place.
 */
export type HostFrom = { back: () => void; from: TradeFrom; label?: { text: string; aria: string } };

/** The friend a press names: enough for the sheet's title before anything is read. */
export type SheetFriend = Pick<OtherSide, "publicId" | "displayName"> & Partial<Pick<OtherSide, "commander">>;

type Host = {
  /**
   * Opens `open` with `friend`, at once. A second press before the sheet covers the page does nothing. `closed` runs when
   * the reader closes it (What's new's Show all comes back), not when it gives way to the confirm or another page, nor when
   * it could not be read, whose toast the page has to show.
   */
  open: (friend: SheetFriend, open: TradeOpen, from?: HostFrom, closed?: () => void) => void;
  /**
   * Reads the sheet's data for `friendPublicId` ahead of a press, so the picker is there when the sheet opens. The read
   * is the same pure read the sheet makes (`openTradeSheetAction`: no write, mail, counter or ledger row); with an answer
   * kept already, or the read out, it does nothing.
   */
  prime: (friendPublicId: string) => void;
};

const HostContext = createContext<Host | null>(null);

export function useTradeSheet(): Host | null {
  return useContext(HostContext);
}

type OpenSheet = { friend: SheetFriend; open: TradeOpen; from?: HostFrom; closed?: () => void };

const readSheet = (friendPublicId: string) => readAgain(tradeSheetKey(friendPublicId), () => openTradeSheetAction(friendPublicId));

export function TradeSheetHost({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const toast = useSpareToast();
  // Two presses before React commits the first: the second is not another open.
  const up = useRef(false);
  useEffect(() => { up.current = sheet !== null; }, [sheet]);
  function prime(friendPublicId: string) {
    if (keptRead(tradeSheetKey(friendPublicId)) !== undefined) return;
    // A failed or empty prime keeps nothing, so the sheet reads for itself.
    readSheet(friendPublicId).catch((e) => captureClientError("trades.prime", e));
  }
  function open(friend: SheetFriend, next: TradeOpen, from?: HostFrom, closed?: () => void) {
    if (up.current) return;
    up.current = true;
    setSheet({ friend, open: next, from, closed });
  }
  return (
    <HostContext.Provider value={{ open, prime }}>
      <TradeConfirmHost>{children}
      {sheet ? (
        <HostSheet key={sheet.friend.publicId} sheet={sheet} onSheet={setSheet}
          // The trade, or the data the picker waits on, could not be read: back to where the press was, which says so.
          onUnread={() => { setSheet(null); toast.fail(); sheet.from?.back(); }} />
      ) : null}
      {toast.node}
      </TradeConfirmHost>
    </HostContext.Provider>
  );
}

const sheetKey = (o: TradeOpen) => (o.kind === "trade" ? o.id : o.kind === "askBack" ? `ask:${o.fromRequestId}` : "new");

/**
 * The open sheet. It reads the router itself, so a host with no sheet open (every deck page, and the tests that render
 * one) needs no app router mounted.
 */
function HostSheet({ sheet, onSheet, onUnread }: {
  sheet: OpenSheet; onSheet: (s: OpenSheet | null) => void; onUnread: () => void;
}) {
  const router = useRouter();
  const { publicId } = sheet.friend;
  const [data, setData] = useState<TradeSheetData | null>(() => keptRead<TradeSheetData>(tradeSheetKey(publicId)) ?? null);
  // Whether the picker is on screen with nothing to draw: only then does a failed read close the sheet.
  const needed = useRef(false);
  const live = useRef(true);
  // The read this sheet is waiting on: asking again while it is out (the mount and the picker both do) is the same read.
  const out = useRef<Promise<TradeSheetData | null> | null>(null);
  const retried = useRef(false);
  function read() {
    const mine = readSheet(publicId);
    if (out.current === mine) return;
    out.current = mine;
    mine.then((next) => {
      if (!live.current || out.current !== mine) return;
      out.current = null;
      if (next) setData(next);
      else missed();
    }, (e) => {
      captureClientError("trades.sheet", e);
      if (!live.current || out.current !== mine) return;
      out.current = null;
      // Read once more: the read that failed may be a prime made long before the press.
      if (retried.current) { missed(); return; }
      retried.current = true;
      read();
    });
  }
  function missed() {
    if (needed.current && !data) onUnread();
  }
  // The reader shared their spares from the picker: a read already out was asked before the share, so this one is its own.
  // Answers whether the new data came.
  async function shared(): Promise<boolean> {
    router.refresh();
    dropReads(tradeSheetKey(publicId));
    const mine = readSheet(publicId);
    out.current = mine;
    let next: TradeSheetData | null = null;
    try {
      next = await mine;
    } catch (e) {
      captureClientError("trades.sheet", e);
    }
    if (live.current && out.current === mine) {
      out.current = null;
      if (next) setData(next);
    }
    return next !== null;
  }
  // On mount, and after the sheet's own effect: actions run one at a time, so a trade the sheet reads goes out first.
  const start = useEffectEvent(read);
  useEffect(() => {
    live.current = true;
    start();
    return () => { live.current = false; };
  }, []);
  const friend: OtherSide = data?.friend ?? { publicId, displayName: sheet.friend.displayName, commander: sheet.friend.commander ?? null };
  // Its own provider: the host sits beside its page, outside whatever provider the page keeps for its own cards.
  return (
    <CardDetailProvider onWishlistWrite={() => router.refresh()}>
    <TradeSheet key={sheetKey(sheet.open)} friend={friend} open={sheet.open} ready={data !== null} held={data?.held ?? false}
      theirSpares={data?.theirSpares ?? NONE} decks={data?.decks ?? NONE} yourSpares={data?.yours ?? NONE}
      sharing={data?.sharing} onShared={shared} offered={data?.offered ?? NO_MARKS}
      promised={data?.promised ?? NO_MARKS} asked={data?.asked ?? NO_MARKS} prices={data?.prices ?? NO_PRICES}
      onUnread={onUnread}
      onNeedPicker={(needs) => { needed.current = needs; if (needs) read(); }}
      back={sheet.from && sheet.open.kind === "new"
        ? { label: sheet.from.label?.text ?? t.sheet.back, aria: sheet.from.label?.aria ?? t.sheet.backAria, onBack: () => { const from = sheet.from; onSheet(null); from?.back(); } }
        : undefined}
      onClose={() => { onSheet(null); sheet.closed?.(); }}
      onLeave={() => onSheet(null)}
      onOpen={(o) => {
        // From a deck or All shopping, a trade opens on the friend's Spares tab (D4), named for where it came from.
        if (sheet.from && o.kind === "trade") {
          // The sheet's Back entry stays under the new route: released first, its `history.back()` cancels the push.
          leaveDialogsForNavigation();
          onSheet(null);
          router.push(tradeHref(publicId, o.id, sheet.from.from));
          return;
        }
        onSheet({ ...sheet, open: o });
        // A send (or a press on an offered card) moves the sheet on, so the cap and the offered markers are read again
        // behind it; the sheet stays drawn meanwhile, and a failed re-read keeps what it had.
        read();
      }} />
    </CardDetailProvider>
  );
}

const NONE: never[] = [];
const NO_MARKS: Record<string, never> = {};
/** No figure and no store line: drawn by nothing, since a sheet with no trade read and no spares draws shapes. */
const NO_PRICES: TradePrices = { store: "manapool", cents: {}, dated: null };

/**
 * Make it a trade on a feed row's Yes receipt (What's new A1, Home's lead A2): one rule for both, a Yes to an ask, never
 * to an offer (an offer is already a give). Draws nothing otherwise, so the caller wraps it in its own action line.
 */
export function FeedAskBack({ item, answered, size, onOpen, onClosed }: {
  item: FeedView; answered: string | null; size: "row" | "lead";
  /** In What's new's Show all, which gives way first and then runs the open (#3371). Absent, it opens at once. */
  onOpen?: (then: () => void) => void;
  /** The reader closed the sheet: Show all comes back. */
  onClosed?: () => void;
}) {
  const ask = item.ask;
  if (!ask || ask.offer !== undefined || answered !== "yes" || !item.friend || !item.card) return null;
  return (
    <AskBackPress friendPublicId={item.friend.publicId} friend={item.friend.displayName} requestId={ask.id} size={size} onOpen={onOpen} onClosed={onClosed}
      card={{ oracleId: item.card.oracleId, name: item.card.name, imageUri: item.card.image }} />
  );
}

/**
 * Make it a trade (D1), on the holder's Yes receipt: the row's accent link (A1) or the lead's filled press (A2). It opens
 * the sheet with the Yes card on the reader's side. Without a host above it, it draws nothing.
 */
export function AskBackPress({ friendPublicId, friend, requestId, card, size, onOpen, onClosed }: {
  friendPublicId: string; friend: ThirdPartyName; requestId: string; card: YesCard; size: "row" | "lead";
  onOpen?: (then: () => void) => void; onClosed?: () => void;
}) {
  const host = useTradeSheet();
  if (!host) return null;
  const look = size === "lead"
    ? "inline-flex h-[40px] items-center justify-center rounded-[8px] border-0 bg-[color:var(--accent)] px-[16px] font-sans text-[13.5px] font-semibold whitespace-nowrap text-[color:var(--bg)] md:h-[36px] md:text-[13px]"
    : "inline-flex min-h-[44px] items-center whitespace-nowrap border-0 bg-transparent p-0 font-sans text-[13px] font-medium text-[color:var(--accent-text)] md:min-h-[36px]";
  return (
    <button type="button" data-testid="ask-back" aria-haspopup="dialog"
      onClick={() => {
        const open = () => host.open({ publicId: friendPublicId, displayName: friend }, { kind: "askBack", fromRequestId: requestId, yes: card }, undefined, onClosed);
        if (onOpen) onOpen(open);
        else open();
      }}
      {...personAttrs({ "aria-label": t.askBackAria(friend) }, `${look} cursor-pointer`)}>
      {t.askBack} ›
    </button>
  );
}
