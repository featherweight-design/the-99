"use client";

// A combo opened from card details' combo block (combos close UI-3, README call 5, S15): the shipped
// combo body with UI-2's one-piece-away face (`ComboBody` `oneAway`), in a sheet over the card. The
// provider owns it, as it owns the Fits picker (OPEN-8): `ModalChrome` with `overCard` lifts the card
// into the held slot, kept mounted with its scroll and its block still open, and the sheet's close is
// the way back to it, `← {card}` at both widths. A card opened from the partner's plate stacks over
// the sheet (the provider's third layer) and names it `← {card} + {partner}` on its way back.

import { useEffect, useState } from "react";

import { addCardToDeck } from "../../app/decks/actions";
import { nearComboModal } from "../../lib/bracket/combo-modal";
import type { PrintingPrices } from "../../lib/cards/price-lookup";
import type { BrowseCard } from "../../lib/collection/browse";
import { printedNameOf, resolvedPrinting } from "../../lib/collection/browse";
import { holdingDecks } from "../../lib/combos/holding-decks";
import type { CardCombo, CardComboWhere } from "../../lib/combos/near-combos";
import { cardSheetCopy } from "../../lib/copy/card-carousel";
import { combosCloseCopy } from "../../lib/copy/combos-close";
import { feedCopy } from "../../lib/copy/feed";
import { DECK_ADD_FALLBACK_MESSAGE } from "../../lib/decks/mutation-result";
import { priceOf, priceQualifier, priceState } from "../../lib/decks/price";
import { ComboGlyph } from "./combo-glyph";
import { MissingPieceWhereLine } from "../decks/combo-where-line";
import { MutationError } from "../ui/mutation-error";
import { ComboBody, ModalChrome, type FindingArt } from "../decks/receipt-modal";
import { useDeckMutation } from "../decks/use-deck-mutation";
import { GhostButton } from "../ui/button";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { waiting } from "../ui/pending-mark";
import { captureEngagement } from "../../lib/analytics/posthog";

const copy = combosCloseCopy;

/**
 * Pure: where the card the combo was opened FROM is (OPEN-10), from what the card already carries: in
 * the deck in scope; else a spare; else every copy in other decks; else its buy tag's figure. Null for
 * an owned card whose claims could not be read (`availability: null`): where its copies are is unknown,
 * and a buy tag beside a card the modal calls owned would be false.
 */
export function openedCardWhere(card: BrowseCard, inScope: boolean): CardComboWhere | null {
  if (inScope) return { kind: "inDeck" };
  const a = card.availability;
  if (!a && card.quantity > 0) return null;
  if (a && a.owned > 0) return a.free > 0 ? { kind: "spare" } : { kind: "elsewhere", decks: holdingDecks(a) };
  return { kind: "buy", ...cheapestLive(card.prices), soldOut: false };
}

/**
 * Pure: the card's cheapest LIVE figure, a non-foil one first and else a foil or etched one with its
 * qualifier, by the shared price rules (`priceState`, `priceOf`, `priceQualifier`), as the server's
 * read prices a partner (`cheapestNow`, `qualifierOf`). Nothing live: no figure.
 */
export function cheapestLive(prices: PrintingPrices | null | undefined): { cents: number | null; qualifier: string | null } {
  let plain: number | null = null;
  let finish: { cents: number; qualifier: string | null } | null = null;
  for (const fact of Object.values(prices?.byScryfallId ?? {})) {
    const state = priceState(fact, prices?.newestAsOf ?? null);
    const cents = priceOf(fact, state);
    if (cents === null) continue;
    if (state === "priced") {
      if (plain === null || cents < plain) plain = cents;
    } else if (finish === null || cents < finish.cents) {
      finish = { cents, qualifier: priceQualifier(fact, state) };
    }
  }
  if (plain !== null) return { cents: plain, qualifier: null };
  return finish ?? { cents: null, qualifier: null };
}

/**
 * Pure: whether the combo's foot offers `Add {partner}` (OPEN-11): on the deck's own page, for a line
 * of `One piece away · you hold the rest` (the card is in the deck, the partner is not). The read has
 * already kept only partners the deck could add there (`keptInDeckScope`). Anywhere else, the foot is
 * the Spellbook link alone.
 */
export function offersAdd(combo: CardCombo, inScope: boolean, deckId: string | null): boolean {
  const partner = combo.others[0];
  return deckId !== null && inScope && partner !== undefined && partner.state !== "inDeck";
}

/** `ComboBody` while it is read: the pair at the plates' size, each with its where-line, and the lines beside them. */
function ComboLoading() {
  return (
    <LoadingShapes label={copy.card.loading}>
      <div data-testid="combo-loading" className="flex flex-col gap-[16px] px-[16px] py-[16px] md:flex-row md:gap-[20px] md:px-[18px] md:py-[18px]">
        <div className="flex flex-none items-start justify-center gap-[14px] md:w-[288px]">
          {[0, 1].map((i) => (
            <span key={i} className="flex w-[150px] flex-col items-center gap-[8px] md:w-[128px]">
              <span className="block w-full rounded-[9px] bg-[color:var(--elevated)] [aspect-ratio:63/88]" style={{ transform: `rotate(${i ? 2.5 : -2.5}deg)` }} />
              <LineShape w={92} h={8} line={16} />
            </span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-[12px]">
          <LineShape w="38%" h={8} line={15} />
          {["92%", "84%", "88%", "56%"].map((w, i) => <LineShape key={i} w={w} h={9} line={20} />)}
        </div>
      </div>
    </LoadingShapes>
  );
}

export function CardComboSheet({
  card,
  lead,
  combo,
  inScope,
  deckId,
  onClose,
  onAddLanded,
  onAddSettled,
}: {
  /**
   * The card the combo was opened from, under the sheet. Absent for the combo the feed opens on its own (small items 12
   * PR 3b): the `.hd2` head in place of the way back, both pieces' where-lines from `combo.others`, and no Add.
   */
  card?: BrowseCard;
  /** The `.hd2` head's lead, with no card (the feed item's line). */
  lead?: string;
  /** Null while the combo the feed opened is read: the sheet stands open on its shapes. */
  combo: CardCombo | null;
  /** The deck in scope lists the card (the block's split). */
  inScope: boolean;
  /** The deck page's deck, which Add adds to; null anywhere else. */
  deckId: string | null;
  onClose: () => void;
  /** Add wrote: the provider re-reads the card once it is live again, even if this sheet has gone. */
  onAddLanded: () => void;
  /** Add's redraw landed: the provider returns to the card unless a card is open over this sheet. */
  onAddSettled: () => void;
}) {
  const { isPending, error, run } = useDeckMutation(false, DECK_ADD_FALLBACK_MESSAGE);
  // Back to the card only once the action's transition has settled, which for a revalidating action
  // is when the redrawn page (and the deck's new list) has landed: the card's block then reads again
  // against the list that holds the partner, and its line moves to `Whole in this deck`.
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (added && !isPending) onAddSettled();
  }, [added, isPending, onAddSettled]);

  if (!combo) {
    return (
      <ModalChrome title={copy.card.loading} closeLabel={copy.card.closeAria} onClose={onClose} width={760} hold backKind={cardSheetCopy.back.kinds.combo}
        eyebrow={feedCopy.news.kinds.combo.name} lead={lead} titleNode={<LineShape w={240} h={12} line={24} className="anim-skeleton" />}>
        <ComboLoading />
      </ModalChrome>
    );
  }

  const partner = combo.others[0];
  const name = card ? printedNameOf(card) : "";
  // The opened card first, then the partner: the line reads `with {partner}` (OPEN-10). With no card, every piece is in `others`.
  const pieces = card
    ? [{ oracleId: card.oracleId, name }, ...(partner ? [{ oracleId: partner.oracleId, name: partner.name }] : [])]
    : combo.others.map((o) => ({ oracleId: o.oracleId, name: o.name }));
  const art: FindingArt = new Map([
    ...(card ? [[card.oracleId, { name, imageUri: resolvedPrinting(card)?.imageUri ?? card.imageUri }] as const] : []),
    ...(card ? (partner ? [partner] : []) : combo.others).map((o) => [o.oracleId, { name: o.name, imageUri: o.imageUri }] as const),
  ]);
  const title = copy.detail.name(pieces.map((p) => p.name));
  const back = card ? copy.card.backAria(name) : "";
  const add = card && partner && offersAdd(combo, inScope, deckId) ? partner : null;

  return (
    <ModalChrome
      title={title}
      closeLabel={copy.card.closeAria}
      onClose={onClose}
      width={760}
      // Opened by the feed, before the combo is read: one height from the press.
      hold={!card}
      backKind={cardSheetCopy.back.kinds.combo}
      // `.bk2`, as the combo pushed inside the deck's list draws it: `← {card}` and the close, the
      // title spoken only (the body's own heading names the combo). With no card, `.hd2` instead: the feed
      // kind's name over the pair (with the lemniscate) and the item's line, and a bare close.
      {...(card
        ? {
            back: { label: name, aria: back, onBack: onClose },
            // Lifts the card into the held slot under the sheet (its header is `back`'s, which wins).
            overCard: { name, backAria: back },
          }
        : {
            eyebrow: feedCopy.news.kinds.combo.name,
            lead,
            titleNode: (
              <span className="flex flex-wrap items-center gap-x-[8px]">
                <ComboGlyph />
                {pieces.map((p, i) => (
                  <span key={p.oracleId}>
                    {i > 0 ? <span className="font-normal text-[color:var(--fg-faint)]"> + </span> : null}
                    {p.name}
                  </span>
                ))}
              </span>
            ),
          })}
    >
      <div data-card-combo={combo.variantId}>
        <ComboBody
          combo={nearComboModal({ ...combo, pieces })}
          art={art}
          untitled={!card}
          oneAway={{
            platesInert: isPending,
            // Outlined only where the deck lacks it: a whole combo has no missing piece.
            missingOracleId: card && inScope && partner && partner.state !== "inDeck" ? partner.oracleId : undefined,
            stillOracleId: card?.oracleId,
            onStill: onClose,
            where: (oracleId) => {
              // No card: both plates say where the reader's copy is, from the same decision (`MissingPieceWhere`).
              if (!card) return <MissingPieceWhereLine where={combo.others.find((o) => o.oracleId === oracleId)?.where ?? { kind: "spare" }} on="plate" />;
              const where = oracleId === card.oracleId ? openedCardWhere(card, inScope) : (partner?.where ?? { kind: "spare" });
              return where ? <MissingPieceWhereLine where={where} on="plate" /> : null;
            },
            action: add ? (
              <>
                <GhostButton
                  onClick={() => {
                    if (isPending) return;
                    run(async () => {
                      const outcome = await addCardToDeck(deckId!, add.oracleId);
                      if (!outcome || outcome.ok) {
                        captureEngagement("deck_card_added", { via: "combo" });
                        onAddLanded();
                        setAdded(true);
                      }
                      return outcome;
                    });
                  }}
                  disabled={added}
                  {...waiting(isPending)}
                  className="h-[44px] md:h-[36px] min-h-0 md:min-h-0 rounded-[9px] px-[18px] text-[13.5px] font-semibold disabled:opacity-50"
                >
                  {copy.detail.add(add.name)}
                </GhostButton>
                {error ? <MutationError message={error} /> : null}
              </>
            ) : null,
          }}
        />
      </div>
    </ModalChrome>
  );
}
