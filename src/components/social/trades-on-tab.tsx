"use client";
// Friend trades on a friend's Spares tab (handoff `design_handoff_the99_friend_trades`, Spares S0/S0w/S9 and Ask S1):
// the Trades with X box above the spares, the trade sheet over the tab, and the spares sheet's Trade press. One sheet at
// a time: a Trade press closes the spares sheet before the trade sheet opens on the pressed card. `?trade=<id>` opens
// that trade on landing, once, and is stripped from the address first (`mirrorUrl`), as `?spare=` is.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { mirrorUrl } from "../../lib/url/mirror";
import { useHydrated } from "../ui/hydrated-art";
import type { FriendSpareLine } from "../../lib/social/spares";
import type { SpareBrowseLine } from "../../lib/social/spare-browse";
import type { DeckRef } from "../../lib/decks/deck-need";
import type { OtherSide } from "../../lib/social/spare-requests";
import type { OfferedTo, PromisedTo, TradeListRow, TradePrices, TradeView } from "../../lib/social/trade-reads";
import { TradesHead } from "./trades-head";
import { TradeConfirmHost } from "./trade-confirm";
import { TradeSheet, type TradeOpen } from "./trade-sheet";
import { TradePressContext, type AskPress } from "./friend-spares";
import { useSpareToast } from "./spare-answer";
import { usePageSpares } from "./spare-markers";

/** What the page read for trades with this friend; absent, the tab draws no trades. */
export type TabTrades = {
  /** The friend, as the trade reads draw them (a `ThirdPartyName`). */
  friend: OtherSide;
  rows: TradeListRow[];
  /** Q10: an offer of the reader's to this friend is unanswered. */
  held: boolean;
  /** The reader's own spares as this friend sees them (`loadOwnSparesFor`). */
  yours: FriendSpareLine[];
  /** False while this friend can't see the reader's spares, so `yours` is empty whatever the reader owns. */
  sharing: boolean;
  /** Q9: the reader's spares already in one of their open offers. */
  offered: Record<string, OfferedTo[]>;
  /** The reader's spares a Yes of theirs already promised, with who to (`loadPromisedTo`). */
  promised: Record<string, PromisedTo[]>;
  /** The reader's open asks to this friend, by card: the copies asked for (`loadAskedOf`, addendum-agreed C6). */
  asked: Record<string, number>;
  prices: TradePrices;
  /** `?trade=`'s trade, when it is one of the reader's; null otherwise. */
  landing: TradeView | null;
  now: Date;
};

const OpenTrade = createContext<((open: TradeOpen) => void) | null>(null);
const NoteAsk = createContext<((press: AskPress) => void) | null>(null);

export function TradesOnTab({ friend, theirSpares, decks, trades, children }: {
  friend: OtherSide; theirSpares: readonly SpareBrowseLine[]; decks: readonly DeckRef[]; trades: TabTrades; children: ReactNode;
}) {
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  const [open, setOpen] = useState<TradeOpen | null>(null);
  const toast = useSpareToast();
  // Asks to this friend that landed on the tab since the page read `trades.asked` (the ask actions revalidate nothing),
  // so the picker draws Asked on a card asked for a moment ago. A fresh read (a new `trades.asked`) replaces them.
  const [since, setSince] = useState<{ base: Record<string, number>; asks: Record<string, number> }>({ base: trades.asked, asks: {} });
  const landedAsks = since.base === trades.asked ? since.asks : NO_ASKS;
  const asked = useMemo(() => ({ ...trades.asked, ...landedAsks }), [trades.asked, landedAsks]);
  const noteAsk = useCallback((press: AskPress) => {
    if (press.friend.publicId !== friend.publicId) return;
    setSince((now) => ({ base: trades.asked, asks: { ...(now.base === trades.asked ? now.asks : {}), [press.oracleId]: press.copies } }));
  }, [friend.publicId, trades.asked]);
  const hydrated = useHydrated();
  const timeZone = hydrated ? undefined : "UTC";
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current) return;
    landed.current = true;
    const url = new URL(window.location.href);
    // Only a parameter still in the address lands: a Back that remounts the tab must not reopen the sheet.
    if (!url.searchParams.has("trade")) return;
    url.searchParams.delete("trade");
    mirrorUrl(url);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is read only after mount, and decides the sheet
    if (trades.landing) setOpen({ kind: "trade", id: trades.landing.id, view: trades.landing });
  }, [trades.landing]);
  return (
    <TradeConfirmHost>
    <OpenTrade.Provider value={setOpen}>
      <NoteAsk.Provider value={noteAsk}>
      <TradesHead friend={friend.displayName} rows={trades.rows} held={trades.held} now={trades.now} timeZone={timeZone}
        onOpen={(id) => setOpen({ kind: "trade", id, row: trades.rows.find((r) => r.id === id) })} onPropose={() => setOpen({ kind: "new" })} />
      {children}
      {open ? (
        <CardDetailProvider onWishlistWrite={refresh}>
        <TradeSheet key={open.kind === "trade" ? open.id : "new"} friend={friend} open={open} held={trades.held} theirSpares={theirSpares} decks={decks} yourSpares={trades.yours} sharing={trades.sharing} onShared={refresh}
          offered={trades.offered} promised={trades.promised} asked={asked} prices={trades.prices} onClose={() => setOpen(null)} onOpen={setOpen}
          onUnread={() => { setOpen(null); toast.fail(); }} />
        </CardDetailProvider>
      ) : null}
      {toast.node}
      </NoteAsk.Provider>
    </OpenTrade.Provider>
    </TradeConfirmHost>
  );
}

const NO_ASKS: Record<string, number> = {};

/** Records an ask that landed on the tab for the trade picker's Asked chip; null outside `TradesOnTab`. */
export function useNoteAsk(): ((press: AskPress) => void) | null {
  return useContext(NoteAsk);
}

/** Opens the tab's trade sheet (the Wanted call-out's Trade press); null outside `TradesOnTab`. */
export function useOpenTrade(): ((open: TradeOpen) => void) | null {
  return useContext(OpenTrade);
}

/**
 * The spares sheet's Trade press, inside `FriendSparesProvider` (whose sheet it closes first). Held (Q10), the row says
 * Offer waiting instead.
 */
export function TradePressBridge({ friend, held, wants, open, children }: {
  friend: string; held: boolean; wants: readonly string[]; open: number; children: ReactNode;
}) {
  const setOpen = useContext(OpenTrade);
  const spares = usePageSpares();
  // Every other friend on the card (spare sheet decks R1, call 2): the deck page's rows, from `TradeFromList` around this.
  const others = useContext(TradePressContext);
  if (!setOpen) return <>{children}</>;
  return (
    <TradePressContext.Provider value={{
      of: (id) => (id === friend ? { held, wants, open } : (others?.of(id) ?? null)),
      onTrade: (to, oracleId, from) => {
        if (to !== friend) { others?.onTrade(to, oracleId, from); return; }
        spares?.close(); setOpen({ kind: "new", first: oracleId });
      },
    }}>
      {children}
    </TradePressContext.Provider>
  );
}
