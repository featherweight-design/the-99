"use client";
// A friend's wishlist, view only (Social R2 P3; menu and Home PR 7: the Wishlist tab). Its tiles are the Wishlist tab's own
// (`WishlistTileFace`), captioned `wants N` and never an owned count, with no stepper; a press opens card details as on the
// tab. A collected card has left the list (round 3), so there is no collected state.

import { notLegalSpoken } from "../../lib/cards/not-legal";
import { useEffect, useRef, useState } from "react";
import type { FriendWishlistLine } from "../../lib/social/wishlist";
import type { HaveItCard } from "../../lib/social/spare-offers";
import { PersonText, type ThirdPartyName } from "../../lib/person-name";
import { socialCopy } from "../../lib/copy/social";
import { CARD_GRID_TRACKS } from "../ui/card-grid";
import { CardDetailProvider, CardDetailTrigger, cardDetailCopy, type SiblingCard } from "../cards/card-detail-provider";
import { WISHLIST_TILE_SHELL, wishlistCaptionText, type WishlistTileCard } from "../wishlist/wishlist-tile";
import { tradeCopy } from "../../lib/copy/trades";
import type { WishlistTradeFacts } from "../../lib/social/trade-reads";
import { HaveCallout, HavePress, HaveSheet, HaveTileFace, type HaveFilter, type HaveTrade } from "./friend-wishlist-have";
import { TradeSheetHost, useTradeSheet } from "./trade-sheet-host";

const p = socialCopy.friendPage;

/** How many tiles ask for their art in the server HTML: the first screen, as the collection grid does. */
const EAGER_TILES = 4;

export function FriendWishlist(props: {
  name: ThirdPartyName; friendPublicId: string; lines: FriendWishlistLine[]; haves: HaveItCard[];
  /** The reader's trade facts with this friend, read with the page; null when the read failed (the tab draws as shipped). */
  trade: WishlistTradeFacts | null;
}) {
  return <TradeSheetHost><FriendWishlistBody {...props} /></TradeSheetHost>;
}

/**
 * The Trade presses (call-out W1, `You have this` W2) are drawn from the facts the page read, so the slot is there at first
 * paint and Offer never moves under a thumb. The sheet's own data is read once on mount (`host.prime`: the same pure read the
 * press would make) so a press opens the sheet at once; an unprimed press keeps the host's loading.
 */
function useHaveTrade({ friendPublicId, trade, canTrade, closeSheet, reopen }: {
  friendPublicId: string; trade: WishlistTradeFacts | null; canTrade: boolean; closeSheet: () => void; reopen: (oracleId: string) => void;
}): HaveTrade | undefined {
  const host = useTradeSheet();
  const primed = useRef(false);
  // Only when a Trade press can draw: the viewer has an offerable spare, no offer is held and no read failed.
  const ready = !!host && !!trade && canTrade && !trade.held;
  useEffect(() => {
    if (!ready || primed.current) return;
    primed.current = true;
    host.prime(friendPublicId);
  }, [ready, host, friendPublicId]);
  if (!host || !trade) return undefined;
  const from = { kind: "wishlist" as const, publicId: friendPublicId };
  return {
    held: trade.held,
    open: trade.open,
    live: (oracleId) => trade.yoursLive[oracleId] ?? null,
    pending: host.pending,
    onPropose: () => host.open(friendPublicId, { kind: "new", side: "you" }, "new"),
    onTrade: (oracleId) => {
      closeSheet();
      host.open(friendPublicId, { kind: "new", mine: oracleId }, `have:${oracleId}`, {
        back: () => reopen(oracleId),
        from,
        label: { text: tradeCopy.sheet.backHave, aria: tradeCopy.sheet.backHaveAria },
      });
    },
  };
}

function FriendWishlistBody({ name, friendPublicId, lines, haves, trade }: {
  name: ThirdPartyName; friendPublicId: string; lines: FriendWishlistLine[]; haves: HaveItCard[]; trade: WishlistTradeFacts | null;
}) {
  // The cards the reader can spare, as the read found them; a write's reply patches one card for the visit.
  const [patches, setPatches] = useState<Record<string, Partial<HaveItCard>>>({});
  const [filter, setFilter] = useState<HaveFilter>("all");
  const [opened, setOpened] = useState<string | null>(null);
  const have = new Map(haves.map((c) => [c.oracleId, { ...c, ...patches[c.oracleId] }]));
  const spareLines = lines.filter((l) => have.has(l.oracleId));
  // A spare under the reader's Offer threshold draws its muted press but stays out of the filter.
  const shown = filter === "spare" ? spareLines.filter((l) => !have.get(l.oracleId)!.under) : lines;
  const openedLine = opened ? lines.find((l) => l.oracleId === opened) : undefined;
  const openedHave = opened ? have.get(opened) : undefined;
  const haveTrade = useHaveTrade({
    friendPublicId, trade, canTrade: spareLines.some((l) => !have.get(l.oracleId)!.under),
    closeSheet: () => setOpened(null), reopen: setOpened,
  });
  // The tiles in their order, so card details steps through the friend's list.
  const siblings: SiblingCard[] = lines.map((l) => ({ oracleId: l.oracleId, name: l.name, imageUri: l.imageUri }));
  return (
    <>
      <h2 className="m-0 mt-[22px] flex items-baseline gap-[10px] pb-[10px] [border-bottom:1px_solid_var(--border)] md:mt-[28px]">
        {/* A name may be 30 unbroken characters: the title shrinks and truncates, and the count keeps its place. */}
        <span className="min-w-0 truncate font-sans text-[16px] font-semibold text-[color:var(--fg)] md:text-[19px]"><PersonText text={p.head(name)} /></span>
        <span className="flex-none font-mono text-[13px] font-normal text-[color:var(--fg-faint)]">{lines.length}</span>
      </h2>

      <HaveCallout
        haves={spareLines.map((l) => have.get(l.oracleId)!)}
        total={lines.length}
        filter={filter}
        onFilter={setFilter}
        trade={haveTrade}
      />

      {lines.length === 0 ? (
        <div className="mt-[16px] flex items-center gap-[28px] rounded-[12px] px-[20px] py-[22px] [border:1px_dashed_var(--border-dashed)] md:mt-[18px] md:px-[32px] md:py-[30px]">
          <div aria-hidden className="hidden flex-none gap-[10px] md:flex">
            <span className="h-[103px] w-[74px] rounded-[7px] [border:1px_dashed_var(--border-dashed)] [background:repeating-linear-gradient(135deg,var(--surface)_0_3px,var(--surface-rail)_3px_6px)]" />
            <span className="rotate-[4deg] h-[103px] w-[74px] rounded-[7px] [border:1px_dashed_var(--border-dashed)] [background:repeating-linear-gradient(135deg,var(--surface)_0_3px,var(--surface-rail)_3px_6px)]" />
          </div>
          <div className="flex min-w-0 flex-col gap-[6px]">
            <p className="m-0 font-display text-[18px] font-bold text-[color:var(--fg)] [overflow-wrap:anywhere] md:text-[19px]"><PersonText text={p.emptyTitle(name)} /></p>
            <p className="m-0 max-w-[600px] text-[14px] leading-[1.6] text-[color:var(--fg-muted)] [overflow-wrap:anywhere]"><PersonText text={p.emptyBody(name)} /></p>
          </div>
        </div>
      ) : (
        <CardDetailProvider>
          <ul className={`m-0 grid list-none p-0 ${CARD_GRID_TRACKS} gap-[8px] pt-[12px] md:gap-[20px] md:pt-[16px]`}>
            {shown.map((line, i) => {
              const tile: WishlistTileCard = { name: line.name, imageUri: line.imageUri, want: line.quantity, have: null, ...(line.notLegal ? { notLegal: true as const } : {}) };
              const mine = have.get(line.oracleId);
              return (
              <li key={line.oracleId} className="relative flex flex-col">
                {/* The whole tile is the press that opens card details, as on the Wishlist tab. */}
                <CardDetailTrigger
                  oracleId={line.oracleId}
                  name={line.name}
                  siblings={siblings}
                  imageUri={line.imageUri}
                  ariaLabel={`${cardDetailCopy.triggerAria(line.name)}${notLegalSpoken(line.notLegal)}, ${wishlistCaptionText(tile)}`}
                  className={`${WISHLIST_TILE_SHELL} art-lift-host md:hover:border-[color:var(--accent)] transition-colors`}
                >
                  <HaveTileFace tile={tile} eager={i < EAGER_TILES} press={spareLines.length > 0} />
                </CardDetailTrigger>
                {mine ? <HavePress line={line} have={mine} open={opened === line.oracleId} onOpen={() => setOpened(line.oracleId)} /> : null}
              </li>
              );
            })}
          </ul>
          {openedLine && openedHave ? (
            <HaveSheet
              line={openedLine}
              have={openedHave}
              friend={name}
              friendPublicId={friendPublicId}
              onClose={() => setOpened(null)}
              trade={haveTrade}
              onChange={(patch) => setPatches((p) => ({ ...p, [openedLine.oracleId]: { ...p[openedLine.oracleId], ...patch } }))}
            />
          ) : null}
        </CardDetailProvider>
      )}
    </>
  );
}
