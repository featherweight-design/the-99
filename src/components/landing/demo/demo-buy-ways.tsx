"use client";
// Before you buy, drawn in place: what the app's stand-ins sheet holds for one Shopping row (`StandInsSheet`), a friend's spare first
// and then cheaper cards that do the same job, in the app's own rows. Ask, Take and Undo swap work, in memory: the step's state is
// all they change, and leaving the step puts it back.

import { useId, type ReactNode } from "react";

import { swapToolsCopy } from "../../../lib/copy/swap-tools";
import { spareCopy } from "../../../lib/copy/social";
import type { DeckDetailCard } from "../../../lib/decks/grouping";
import type { DemoBuyWay } from "../../../lib/demo/project-buy-ways";
import type { FriendSpare } from "../../../lib/social/spares";
import { useSwapTools } from "../../../lib/swaps/context";
import { formatLimit, isOverLimit } from "../../../lib/swaps/limit";
import type { SheetRow } from "../../../lib/swaps/sheet-model";
import { CardDetailTrigger } from "../../cards/card-detail-context";
import { CopyLines } from "../../copy-lines";
import { BuyTag } from "../../decks/buy-tag";
import { ReplacingLine, StandInGroup, StandInRow, TakenRow, Thumb } from "../../decks/stand-in-rows";
import { RequestSection, type RequestsCtx } from "../../social/friend-spare-rows";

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
  onTake: (row: SheetRow) => void;
  onUndo: () => void;
}) {
  const titleId = useId();
  const tools = useSwapTools();
  if (!tools) return null;
  const siblings = way.group.rows.map((r) => ({ oracleId: r.oracleId, name: r.name, imageUri: r.imageUri }));
  const line = (text: ReactNode, ink: string) => <p className="m-0 text-[12.5px] leading-[1.55] [text-wrap:pretty]" style={{ color: ink }}>{text}</p>;
  return (
    <section aria-labelledby={titleId} data-testid="demo-buy-sheet" className="overflow-hidden rounded-[14px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)]">
      <h3 id={titleId} className="m-0 border-b border-b-[color:var(--border)] border-[color:var(--border)] px-[16px] py-[12px] font-display text-[17px] font-bold leading-tight text-[color:var(--fg)] md:px-[18px] md:py-[14px]">
        {spares.length > 0 ? spareCopy.modalTitleBoth : copy.title}
      </h3>
      <div className="flex flex-col gap-[12px] px-[16px] pb-[12px] pt-[14px] md:gap-[14px] md:px-[18px] md:pt-[16px]">
        <section className="flex flex-col gap-[6px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] px-[13px] pb-[12px] pt-[11px]">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">{copy.replacing(tools.deckName)}</span>
          <ReplacingLine imageUri={card.imageUri ?? null}>
            <Thumb imageUri={card.imageUri ?? null} side="head" />
            <span aria-hidden="true" className="h-[7px] w-[7px] flex-none rounded-full" style={{ border: "1px dashed var(--fg-faint)" }} />
            <CardDetailTrigger
              oracleId={card.oracleId}
              name={card.name}
              className="cursor-pointer border-0 bg-transparent p-0 text-left text-[14px] font-semibold"
              style={{ color: "var(--fg)", borderBottom: "1px dotted var(--accent)" }}
            >
              {card.name}
            </CardDetailTrigger>
            <BuyTag variant="row" price={card.price ?? null} newestAsOf={newestAsOf} />
            {isOverLimit(card.price, newestAsOf, tools.limitCents) ? (
              <span className="whitespace-nowrap font-mono text-[10px] text-[color:var(--warning)]">{swapToolsCopy.row.over(formatLimit(tools.limitCents))}</span>
            ) : null}
          </ReplacingLine>
          <p className="m-0 font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-muted)]"><CopyLines lines={way.job} sep=" · " /></p>
        </section>
        {spares.length > 0 ? <RequestSection key={card.oracleId} spares={spares} card={card} requests={requests} canBuy={false} /> : null}
        {taken ? line(copy.takenNote(card.name), "var(--fg-muted)") : way.lead ? line(<CopyLines lines={way.lead} />, "var(--fg-body)") : null}
        <StandInGroup group={way.group} keep={taken}>
          {(row) =>
            taken === row.oracleId ? (
              <TakenRow key={row.oracleId} cut={card.name} add={row.name} busy={false} error={null} onUndo={onUndo} />
            ) : (
              <StandInRow
                key={row.oracleId}
                row={row}
                newestAsOf={listAsOf}
                take={{ onTake: taken ? null : () => onTake(row), taking: false, busy: false, refused: null, error: null, cut: card.name }}
                siblings={siblings}
              />
            )
          }
        </StandInGroup>
      </div>
    </section>
  );
}
