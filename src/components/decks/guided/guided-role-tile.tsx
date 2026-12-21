"use client";

import { useId } from "react";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { ReadyCard } from "../../../lib/guided/ready-v2";
import { CardDetailTrigger } from "../../cards/card-detail-context";
import { TILE_ART_RATIO } from "../../ui/card-tile-caption";
import { HydratedImg } from "../../ui/hydrated-art";
import { BuyTag } from "../buy-tag";

const copy = guidedBuildCopy.run.result;

/**
 * A card's marks: that the player kept it, and the shipped buy tag with its price. The run's read carries no table-wide newest date:
 * a price that is no longer live arrives with `soldOut` set (`livePrices`), so the tag compares `asOf` with itself.
 */
export function Marks({ card, id }: { card: ReadyCard; id: string }) {
  if (!card.buy && !card.kept) return null;
  return (
    <span id={id} className="flex flex-none items-center gap-[8px]">
      {card.kept && <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[color:var(--accent-text)]">{copy.roles.kept}</span>}
      {card.buy && <BuyTag variant="row" price={card.price} newestAsOf={card.price?.asOf ?? null} />}
    </span>
  );
}

/** A sheet tile: the card's image over its name and marks; with no image the plate holds the name instead. The image is large enough to know the card by, so the tile carries no reason. */
export function RoleTile({ card }: { card: ReadyCard }) {
  const copies = card.quantity ?? 1;
  const id = useId();
  return (
    <li className="flex min-w-0 flex-col gap-[6px]">
      <CardDetailTrigger oracleId={card.oracleId} name={card.name} imageUri={card.imageUri ?? undefined} describedBy={card.buy || card.kept ? `${id}-marks` : undefined} className="relative block w-full overflow-hidden rounded-[4.5%/3.2%] bg-[color:var(--elevated)]" style={{ aspectRatio: TILE_ART_RATIO }}>
        {card.imageUri
          ? <HydratedImg src={card.imageUri} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
          : <span className="flex h-full items-center justify-center p-[6px] text-center text-[11px] leading-[1.35] text-[color:var(--fg-muted)]">{card.name}</span>}
      </CardDetailTrigger>
      <span className="flex min-w-0 flex-col items-start gap-[4px]">
        <span aria-hidden className="flex max-w-full items-baseline gap-[5px] text-[12px] leading-[1.35] text-[color:var(--fg)]">{card.imageUri && <span className="truncate">{card.name}</span>}{copies > 1 && <span className="flex-none font-mono text-[11px] text-[color:var(--fg-muted)]">{`×${copies}`}</span>}</span>
        <Marks card={card} id={`${id}-marks`} />
      </span>
    </li>
  );
}
