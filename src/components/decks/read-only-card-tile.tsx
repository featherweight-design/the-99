"use client";

// The read-only form of `DeckCardTile` (precons R4 §6, design table §G: the open precon in Card view).
// A separate component rather than a prop on the deck's tile, because that tile's hooks assume a deck:
// it removes, locks, reads the draft and reports failures, and none of that has a deck to act on here
// (audit finding 4). What it shares is the anatomy: `TILE_SHELL`, the 63:88 art box with its bottom
// corners clipped, and `CardTileCaption` with a sub-line.
//
// It draws only what the read-only list row draws: the ownership dot (and `not owned` beside an
// unowned one, since there is no buy tag to say it), the name, and the precon's printing. No `✕`
// column, buy tag, availability chip, proxy mark, lock, draft edge, dimming or verdict. Card details
// open on press, on the printing the provider was given. A tile draws no hover preview: the art on it is already
// about the size of one.

import { printedFaceName, printedNameOf } from "../../lib/collection/browse";
import { preconsCopy } from "../../lib/copy/precons";
import { addPanelCopy, ownedStateCopy } from "../../lib/copy/decks-builder";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { CardDetailTrigger, cardDetailCopy, type Sibling } from "../cards/card-detail-provider";
import { CardTileCaption, TILE_ART_CLIP_SCALED, TILE_ART_RATIO, TILE_FIELD, TILE_SHELL_SCALED } from "../ui/card-tile-caption";
import { HydratedImg } from "../ui/hydrated-art";
import { OwnershipDot } from "../ui/ownership-dot";
import { FoilGlint } from "../cards/foil-mark";
import { foilSpoken } from "../../lib/copy/foil-mark";
import { NotLegalMark } from "../cards/not-legal-mark";
import { deckNoticesCopy } from "../../lib/copy/notices";

const copy = preconsCopy;

export function ReadOnlyCardTile({
  card,
  siblings,
  basic,
}: {
  card: DeckDetailCard;
  siblings?: readonly Sibling[];
  /** A basic land, drawn as one dashed tile per name at the foot of Lands: in Lands' figure, never in
   *  what you own, so no dot. `arts` is how many printings of it the precon holds. */
  basic?: { arts: number };
}) {
  const printing =
    card.printedSetCode && card.printedCollectorNumber
      ? `${card.printedSetCode.toUpperCase()} ${card.printedCollectorNumber}`
      : null;
  const sub = basic && basic.arts > 1 && card.printedSetCode
    ? copy.open.basicArts(card.printedSetCode.toUpperCase(), basic.arts)
    : printing;
  const fullName = printedNameOf(card);
  // The box's own foil copies, by the film's rule (only over art). The glint is silent, so the trigger's label says it.
  const foilFinish = card.imageUri && card.printedFoil ? ("foil" as const) : undefined;
  // Not legal in Commander (banned mark handoff, C2): the `!` is aria-hidden, so the trigger's label says it after the finish.
  const markClause = foilSpoken(foilFinish) + (card.notLegal ? `, ${deckNoticesCopy.card.spoken}` : "");

  return (
    <li className={`flex flex-col ${TILE_FIELD}`} data-testid={basic ? "read-only-basic-tile" : "read-only-card-tile"}>
      <div
        className={`${TILE_SHELL_SCALED} art-lift-host relative ${
          basic
            ? "[border:1px_dashed_var(--border-dashed)] bg-transparent"
            : "bg-[color:var(--surface)] [border:1px_solid_var(--border)] md:hover:[border:1px_solid_var(--border-strong)] transition-colors"
        }`}
      >
        <CardDetailTrigger
          oracleId={card.oracleId}
          name={fullName}
          siblings={siblings}
          // The trigger's label replaces everything nested in it, and the drawn `×N` is aria-hidden,
          // so a card the precon lists more than once says so here, as the deck tile does.
          ariaLabel={
            card.quantity > 1
              ? `${cardDetailCopy.triggerAria(fullName)}, ${copy.open.copiesAria(card.quantity)}${markClause}`
              : markClause ? `${cardDetailCopy.triggerAria(fullName)}${markClause}` : undefined
          }
          className={`relative block w-full overflow-hidden ${TILE_ART_CLIP_SCALED}`}
          style={{ aspectRatio: TILE_ART_RATIO, background: "var(--surface-sunken)" }}
        >
          {card.imageUri ? (
            <HydratedImg
              src={card.imageUri}
              decoding="async"
              className="art-lift absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <span
              className="flex h-full items-center justify-center text-center font-mono text-[9px] leading-[1.4]"
              style={{ color: "var(--fg-locked)" }}
            >
              {addPanelCopy.tile.noArt}
            </span>
          )}
          {/* The foil film (foil handoff R1): the box's foil copies, when every copy of this card in it
              is foil, and only over art. */}
          <span
            aria-hidden
            data-foil={card.imageUri && card.printedFoil ? "foil" : undefined}
            className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]"
          />
        </CardDetailTrigger>

        <CardTileCaption
          meta={
            basic ? (
              <>
                <span className="flex-none" style={{ color: "var(--fg-body)" }}>{copy.open.basicCount(card.quantity)}</span>
                {foilFinish && <FoilGlint finish={foilFinish} precon={{ quantity: card.quantity }} />}
                <span className="min-w-0 truncate" style={{ color: "var(--fg-faint)" }}>{copy.group.basicTag}</span>
              </>
            ) : (
              <>
                <OwnershipDot
                  owned={card.owned}
                  className="w-[8px] h-[8px] flex-none"
                  label={card.owned ? ownedStateCopy.owned : ownedStateCopy.notOwned}
                />
                {foilFinish && <FoilGlint finish={foilFinish} precon={{ quantity: card.quantity }} />}
                {!card.owned && (
                  <span aria-hidden className="flex-none" style={{ color: "var(--fg-faint)" }}>{copy.open.tileNotOwned}</span>
                )}
                {card.quantity > 1 && (
                  <span aria-hidden className="flex-none" style={{ color: "var(--fg-body)" }}>
                    {addPanelCopy.row.quantity(card.quantity)}
                  </span>
                )}
                {card.notLegal ? <NotLegalMark ground="--surface" /> : null}
              </>
            )
          }
          name={printedFaceName(card)}
          nameSub={sub ?? undefined}
        />
      </div>
    </li>
  );
}
