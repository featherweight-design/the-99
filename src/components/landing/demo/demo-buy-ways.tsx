"use client";
// Before you buy, drawn in place: what the app's stand-ins sheet holds for one Shopping row (`StandInsSheet`), a friend's spare first
// and then the closest cheaper cards, in the app's own rows. Ask, Take and Undo swap work, in memory: the step's state is
// all they change, and leaving the step puts it back.

import { useId } from "react";

import { swapToolsCopy } from "../../../lib/copy/swap-tools";
import { spareCopy } from "../../../lib/copy/social";
import type { DeckDetailCard } from "../../../lib/decks/grouping";
import type { DemoBuyWay } from "../../../lib/demo/project-buy-ways";
import type { FriendSpare } from "../../../lib/social/spares";
import { useSwapTools } from "../../../lib/swaps/context";
import { formatLimit, isOverLimit } from "../../../lib/swaps/limit";
import type { StandInRow } from "../../../lib/swaps/sheet-model";
import { BuyTag } from "../../decks/buy-tag";
import { ReplacedCard, StandInPickRow, TakenRow } from "../../decks/stand-in-rows";
import { RequestSection, type RequestsCtx } from "../../social/friend-spare-rows";
import { SheetGroupHeading } from "../../ui/sheet-group";

const copy = swapToolsCopy.sheet;

export function DemoBuySheet({ card, way, spares, requests, newestAsOf, listAsOf, taken, onTake, onUndo }: {
  card: DeckDetailCard;
  way: DemoBuyWay;
  spares: readonly FriendSpare[];
  requests: RequestsCtx;
  /** The deck's price run, for the card replaced, and the list's own, for its rows. */
  newestAsOf: Date | null;
  listAsOf: Date | null;
  /** The stand-in taken for this card, or null. */
  taken: string | null;
  onTake: (row: StandInRow) => void;
  onUndo: () => void;
}) {
  const titleId = useId();
  const tools = useSwapTools();
  if (!tools) return null;
  const siblings = way.picks.map((r) => ({ oracleId: r.oracleId, name: r.name, imageUri: r.imageUri }));
  return (
    <section aria-labelledby={titleId} data-testid="demo-buy-sheet" className="overflow-hidden rounded-[14px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)]">
      <h3 id={titleId} className="m-0 border-b border-b-[color:var(--border)] border-[color:var(--border)] px-[16px] py-[12px] font-display text-[17px] font-bold leading-tight text-[color:var(--fg)] md:px-[18px] md:py-[14px]">
        {spares.length > 0 ? spareCopy.modalTitleBoth : copy.title}
      </h3>
      <div className="flex flex-col gap-[12px] px-[16px] pb-[12px] pt-[14px] md:gap-[14px] md:px-[18px] md:pt-[16px]">
        <ReplacedCard
          card={{ oracleId: card.oracleId, name: card.name, imageUri: card.imageUri ?? null }}
          label={copy.replacing(tools.deckName)}
          rules={way.rules}
          price={
            <>
              <BuyTag variant="row" price={card.price ?? null} newestAsOf={newestAsOf} />
              {isOverLimit(card.price, newestAsOf, tools.limitCents) ? (
                <span className="whitespace-nowrap font-mono text-[10px] text-[color:var(--warning)]">{swapToolsCopy.row.over(formatLimit(tools.limitCents))}</span>
              ) : null}
            </>
          }
        />
        {spares.length > 0 ? <RequestSection key={card.oracleId} spares={spares} card={card} requests={requests} canBuy={false} /> : null}
        {taken ? <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)] [text-wrap:pretty]">{copy.takenNote(card.name)}</p> : null}
        <section aria-label={way.heading}>
          <SheetGroupHeading label={way.heading} note={way.headingNote} />
          <ul className="m-0 list-none p-0 [&>li:last-child]:border-b-0">
            {way.picks.map((row, i) =>
              taken === row.oracleId ? (
                <TakenRow key={row.oracleId} cut={card.name} add={row.name} busy={false} error={null} onUndo={onUndo} />
              ) : (
                <StandInPickRow
                  key={row.oracleId}
                  row={row}
                  best={i === 0}
                  newestAsOf={listAsOf}
                  take={{ onTake: taken ? null : () => onTake(row), taking: false, busy: false, refused: null, error: null, cut: card.name }}
                  siblings={siblings}
                />
              ),
            )}
          </ul>
        </section>
      </div>
    </section>
  );
}
