"use client";
// The Maybeboard: a per-deck parking spot for cards the player is considering. Drawn as the Tokens box is
// (`TokensGroup`): a DeckBox at the foot of Your deck, after every group and after Tokens, with the folding band and a
// note that says once it is not the deck. Nothing here moves the deck's count, Analysis, the bracket, Shopping or the
// buy list, and a row never claims an owned copy: the dot is a fact about the collection.
//
// It follows the deck's List / Card view (`DECK_VIEW_KEY`), as Tokens does. List: the one-line card row, 34px at every
// width: the ownership dot, the name (opens card details), the cost pips, Add to deck and the ✕ (Remove) in its own
// fixed column. Card: the deck's own tile in the deck's own grid, the ✕ in the caption's column, and Add to deck across
// the tile's foot as a token tile's Shopping press.

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { maybeCopy } from "../../lib/copy/maybe";
import type { MaybeCard } from "../../lib/decks/maybe-read";
import { useCardDetailIfAny, useCardIntentIfAny, type SiblingCard } from "../cards/card-detail-provider";
import { ArrivalOrder } from "../ui/arrival-queue";
import { CARD_TILE_CAPTION_H, CardTileCaption, TILE_ART_CLIP_SCALED, TILE_FIELD, TILE_SHELL_SCALED } from "../ui/card-tile-caption";
import { Chevron } from "../ui/chevron";
import { CostPips, COST_PIP_CAP, COST_PIP_SIZE, COST_TRACK } from "../ui/cost-pips";
import { FadingImg } from "../ui/hydrated-art";
import { OwnershipDot } from "../ui/ownership-dot";
import { PreviewButton } from "../ui/preview-button";
import { ROW_SHELL } from "../ui/row-shell";
import { TOUCH_HIT } from "../ui/touch-hit";
import { UndoShell } from "../ui/undo-row";
import { MaybeMark } from "./maybe-mark";
import { useStoredView } from "../ui/use-stored-view";
import { useDeckMaybe, type MaybeSpent } from "./deck-maybe-handle";
import { BAND_GROUND, BAND_HEIGHT, BAND_RULE, DeckBox } from "./deck-box";
import { DECK_VIEW_KEY, isDeckView } from "./group-toggle";
import { HoverPreviewProvider } from "./hover-preview";

/** Whether the box is folded: one preference for every deck, as Tokens has it. Open until this browser says otherwise. */
export const MAYBE_FOLD_KEY = "the99:deck-maybe-fold";
const isFold = (value: string): value is "open" | "closed" => value === "open" || value === "closed";
const HEADING = "deck-maybe-heading";
const PANEL = "deck-maybe-panel";
const copy = maybeCopy;

/** The box, drawn from the deck's provider: nothing outside one, and nothing for a deck that is not the reader's. */
export function MaybeBox() {
  const ctx = useDeckMaybe();
  const [fold, chooseFold] = useStoredView(MAYBE_FOLD_KEY, isFold);
  const [storedView] = useStoredView(DECK_VIEW_KEY, isDeckView);
  // The card whose Undo was just pressed: focus goes back to its row once the card is drawn again.
  const returned = useRef<string | null>(null);
  useEffect(() => {
    const id = returned.current;
    if (!id) return;
    const row = document.querySelector<HTMLElement>(`[data-maybe-id="${CSS.escape(id)}"] button`);
    if (!row) return;
    row.focus();
    returned.current = null;
  }, [ctx]);
  if (!ctx) return null;
  // An undone slot (`restored`) draws its card back in place: it is a card again, not a placeholder.
  const openSlot = (sp: MaybeSpent | undefined) => (sp?.restored ? undefined : sp);
  const { cards: liveCards, spent, add, remove, undo } = ctx;
  // The slots the box draws: its cards, each spent slot kept at the place its card held once the revalidate drops it.
  const slots: Array<{ card: MaybeCard; spent?: MaybeSpent }> = liveCards.map((card) => ({ card, spent: openSlot(spent.get(card.oracleId)) }));
  for (const sp of spent.values()) if (!liveCards.some((x) => x.oracleId === sp.card.oracleId)) slots.splice(Math.min(sp.at, slots.length), 0, { card: sp.card, spent: openSlot(sp) });
  // The count and the empty state read the cards that are still here: a spent slot is not one.
  const cards = liveCards.filter((x) => !spent.get(x.oracleId) || spent.get(x.oracleId)?.restored);
  const unspend = async (id: string) => {
    returned.current = id;
    // A refused or lost Undo leaves the slot drawn: nothing to give focus back to later.
    if (!(await undo(id))) returned.current = null;
  };
  const open = fold !== "closed";
  const tiles = storedView === "card";
  const name = `${copy.box.label} · ${cards.length}`;
  const siblings: SiblingCard[] = cards.map((c) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri }));
  return (
    <DeckBox aria-labelledby={HEADING} className="!mt-[18px] md:!mt-[24px]" data-maybe-box="">
      <h3 id={HEADING} tabIndex={-1} className="m-0 font-normal">
        <button
          type="button"
          aria-label={name}
          aria-expanded={open}
          aria-controls={open ? PANEL : undefined}
          onClick={() => chooseFold(open ? "closed" : "open")}
          className={`flex ${BAND_HEIGHT} w-full cursor-pointer items-center gap-[10px] border-0 py-[8px] pl-[14px] pr-[10px] text-left md:pl-[16px] md:pr-[14px] ${BAND_GROUND} ${open ? BAND_RULE : ""}`}
        >
          <span className="flex min-w-0 flex-col">
            <span>
              <span aria-hidden className="mr-[8px] text-[color:var(--accent-text)]">◆</span>
              {copy.box.label}
              <span className="ml-[8px] font-mono text-[11px] font-medium tracking-[.08em] text-[color:var(--accent-text)]">{cards.length}</span>
            </span>
            {/* The phone has no right-hand note: it reads as a sub-line under the title. */}
            <span className="font-mono text-[10.5px] font-normal leading-[1.5] text-[color:var(--fg-locked)] md:hidden">{copy.box.note}</span>
          </span>
          <span className="ml-auto hidden font-mono text-[10.5px] font-normal text-[color:var(--fg-locked)] md:inline">{copy.box.note}</span>
          <Chevron kind="disclosure" open={open} className="ml-auto flex-none text-[color:var(--fg-muted)] md:ml-[6px]" />
        </button>
      </h3>
      {open ? (
        <div id={PANEL} className={tiles && slots.length ? "px-[12px] py-[12px] md:px-[14px] md:py-[14px]" : "px-[8px] py-[10px] md:px-[14px] md:py-[14px]"}>
          {slots.length === 0 ? (
            // The cart's small empty block, at one line: the dashed edge and the list's own mark on a soft plate.
            <div data-maybe-empty="" className="flex items-center gap-[12px] rounded-[10px] border border-dashed border-[color:var(--border-dashed)] px-[14px] py-[12px]">
              <span aria-hidden className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-[9px] bg-[color:color-mix(in_oklab,var(--accent)_12%,transparent)] text-[color:var(--accent-text)]">
                <MaybeMark size={22} />
              </span>
              <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{copy.box.empty}</p>
            </div>
          ) : (
            <HoverPreviewProvider>
              <ArrivalOrder>
                {tiles ? (
                  // The deck's own Card view declaration (`DecklistGroup`), as Tokens has it.
                  <ul className="m-0 grid list-none grid-cols-2 items-stretch gap-[12px] p-0 md:grid-cols-[repeat(auto-fill,minmax(178px,1fr))] md:gap-[20px]">
                    {slots.map(({ card: c, spent: sp }) => sp ? (
                      <MaybeUndoTile key={c.oracleId} spent={sp} onUndo={() => unspend(c.oracleId)} />
                    ) : (
                      <MaybeTile key={c.oracleId} card={c} siblings={siblings} onAdd={() => add(c)} onRemove={() => remove(c)} />
                    ))}
                  </ul>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-[3px] p-0 md:grid md:gap-x-[20px] md:gap-y-[4px]" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
                    {slots.map(({ card: c, spent: sp }) => sp ? (
                      <MaybeUndoRow key={c.oracleId} spent={sp} onUndo={() => unspend(c.oracleId)} />
                    ) : (
                      <MaybeRow key={c.oracleId} card={c} siblings={siblings} onAdd={() => add(c)} onRemove={() => remove(c)} />
                    ))}
                  </ul>
                )}
              </ArrivalOrder>
            </HoverPreviewProvider>
          )}
        </div>
      ) : null}
    </DeckBox>
  );
}

type PartProps = {
  card: MaybeCard;
  /** The box's cards in order: what card details' Prev/Next page through. */
  siblings: readonly SiblingCard[];
  busy?: boolean;
  onAdd: () => void;
  onRemove: () => void;
};

/** One maybe: the one-line card row with Add to deck and the ✕ in the ✕'s fixed column. */
export function MaybeRow({ card, siblings, busy = false, onAdd, onRemove }: PartProps) {
  const detail = useCardDetailIfAny();
  const intent = useCardIntentIfAny(card.oracleId);
  const open = (e: MouseEvent<HTMLElement>) => detail?.open(card.oracleId, siblings, undefined, { opener: e.currentTarget });
  return (
    <li className="list-none @container" data-maybe-id={card.oracleId}>
      <div
        data-maybe-row=""
        aria-busy={busy}
        className={`group ${ROW_SHELL} min-h-[34px] bg-[color:var(--surface-rail)] px-[9px] py-[7px] hover:bg-[color:var(--elevated-hover)] ${busy ? "opacity-60" : ""}`}
      >
        <OwnershipDot owned={card.owned} className="h-[8px] w-[8px]" />
        <span className="flex min-w-0 flex-auto items-center">
          <PreviewButton
            imageUri={card.imageUri}
            type="button"
            {...intent}
            onClick={open}
            className="min-w-0 cursor-pointer overflow-hidden text-ellipsis whitespace-nowrap border-0 bg-transparent p-0 text-left text-[13.5px] text-[color:var(--fg)]"
          >
            {card.name}
          </PreviewButton>
        </span>
        {card.manaCost ? (
          <span className="flex flex-none items-center">
            <CostPips cost={card.manaCost} size={COST_PIP_SIZE} track={COST_TRACK} cap={COST_PIP_CAP} spoken />
          </span>
        ) : (
          <span aria-hidden className="block w-[72px] flex-none" />
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onAdd}
          aria-label={copy.row.addAria(card.name)}
          className={`-my-[1px] h-[22px] flex-none cursor-pointer whitespace-nowrap rounded-[6px] border border-solid border-[color:var(--accent-dim)] bg-transparent px-[9px] text-[11.5px] font-medium text-[color:var(--accent-text)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] ${TOUCH_HIT}`}
        >
          {/* A phone row is a tight one: the press says Add, and its name says the rest. */}
          <span className="md:hidden">{copy.row.addShort}</span>
          <span className="hidden md:inline">{copy.row.add}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onRemove}
          aria-label={copy.row.removeAria(card.name)}
          className={`flex w-[26px] flex-none cursor-pointer items-center justify-center self-stretch rounded-[6px] border-none bg-transparent text-[13px] leading-none text-[color:var(--border-dashed)] group-hover:text-[color:var(--fg-body)] ${TOUCH_HIT}`}
        >
          ✕
        </button>
      </div>
    </li>
  );
}

const undoWords = (spent: MaybeSpent) => (spent.kind === "removed" ? copy.undo.removed(spent.card.name) : copy.undo.added(spent.card.name));

/** The Undo press of a spent slot: focus lands on it when the slot is drawn (the deck row's `undoRef`), and it holds while the undo runs. */
function useSpentUndo(onUndo: () => Promise<void> | void) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => ref.current?.focus(), []);
  const press = async () => {
    setPending(true);
    try {
      await onUndo();
    } finally {
      setPending(false);
    }
  };
  return { ref, pending, press };
}

/** A spent slot in List view: the deck list's in-place undo on the row's own shell. */
function MaybeUndoRow({ spent, onUndo }: { spent: MaybeSpent; onUndo: () => Promise<void> | void }) {
  const { ref, pending, press } = useSpentUndo(onUndo);
  return (
    <li className="list-none">
      <UndoShell
        marks={{ "data-maybe-undo": spent.kind }}
        shell={`${ROW_SHELL} min-h-[34px] px-[9px] py-[7px]`}
        lead={<span className="h-[8px] w-[8px] flex-none" aria-hidden />}
        label={undoWords(spent)}
        action={copy.undo.action}
        actionAria={copy.undo.actionAria(spent.card.name)}
        onUndo={press}
        pending={pending}
        undoRef={ref}
        error={null}
        errorLine={() => null}
      />
    </li>
  );
}

/** A spent slot in Card view: the deck's `UndoTile` shell (dashed sunken plate at card shape, the line, Undo in the caption's place). */
function MaybeUndoTile({ spent, onUndo }: { spent: MaybeSpent; onUndo: () => Promise<void> | void }) {
  const { ref, pending, press } = useSpentUndo(onUndo);
  return (
    <li className={`flex min-w-0 flex-col ${TILE_FIELD}`} data-maybe-undo={spent.kind}>
      <div className={`${TILE_SHELL_SCALED} flex-1 border border-dashed border-border-strong bg-surface-sunken`}>
        <div className="flex aspect-[63/88] items-center justify-center px-[10px] text-center">
          <span className="font-mono text-[11px] leading-[1.4] text-fg-locked">{undoWords(spent)}</span>
        </div>
        <div className={`flex items-center justify-center ${CARD_TILE_CAPTION_H} px-[9px] md:px-[11px]`}>
          <button
            ref={ref}
            type="button"
            onClick={press}
            disabled={pending}
            aria-label={copy.undo.actionAria(spent.card.name)}
            className="flex h-[44px] cursor-pointer items-center border-0 border-b border-b-accent-shadow bg-transparent px-[12px] text-[12.5px] font-semibold text-accent-text disabled:cursor-default disabled:opacity-50 md:h-auto md:px-0"
          >
            {copy.undo.action}
          </button>
        </div>
      </div>
    </li>
  );
}

/** One maybe in Card view: the deck tile's shell, art and caption (the dot, the name, the ✕ column), then Add to deck. */
export function MaybeTile({ card, siblings, busy = false, onAdd, onRemove }: PartProps) {
  const detail = useCardDetailIfAny();
  const intent = useCardIntentIfAny(card.oracleId);
  const artRef = useRef<HTMLButtonElement>(null);
  const open = (e: MouseEvent<HTMLElement>) => detail?.open(card.oracleId, siblings, undefined, { opener: artRef.current ?? e.currentTarget });
  return (
    <li className={`flex min-w-0 flex-col ${TILE_FIELD} ${busy ? "opacity-60" : ""}`} data-maybe-tile="" data-maybe-id={card.oracleId} aria-busy={busy}>
      <div className={`${TILE_SHELL_SCALED} relative flex-1 bg-[color:var(--surface)] [border:1px_solid_var(--border)] transition-colors md:hover:[border:1px_solid_var(--border-strong)]`}>
        <button
          ref={artRef}
          type="button"
          {...intent}
          onClick={open}
          aria-label={card.name}
          className={`relative block aspect-[63/88] w-full cursor-pointer overflow-hidden border-0 bg-[color:var(--surface-sunken)] p-0 ${TILE_ART_CLIP_SCALED}`}
        >
          {card.imageUri ? (
            <FadingImg src={card.imageUri} alt="" loading="lazy" decoding="async" className="art-lift absolute inset-0 h-full w-full object-cover object-center" />
          ) : null}
          <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]" />
        </button>
        <CardTileCaption
          meta={<OwnershipDot owned={card.owned} className="h-[8px] w-[8px] flex-none" />}
          name={card.name}
          trailing={
            <button
              type="button"
              disabled={busy}
              onClick={onRemove}
              aria-label={copy.row.removeAria(card.name)}
              className="flex w-[44px] flex-none cursor-pointer items-center justify-center self-stretch rounded-[6px] border-none bg-transparent text-[13px] leading-none text-[color:var(--border-dashed)] md:w-[32px] md:opacity-0 md:focus-visible:opacity-100 md:group-hover:text-[color:var(--fg-body)] md:group-hover:opacity-100"
            >
              ✕
            </button>
          }
        />
        <div className="mt-auto border-x-0 border-b-0 border-t-[1px] border-solid border-t-[color:var(--border)] p-[6px_8px] md:p-[3px_8px]">
          <button
            type="button"
            disabled={busy}
            onClick={onAdd}
            aria-label={copy.row.addAria(card.name)}
            className="relative h-[32px] w-full cursor-pointer rounded-[6px] border border-solid border-[color:var(--accent-dim)] bg-transparent text-[12px] font-medium text-[color:var(--accent-text)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] disabled:opacity-60 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[6px] max-md:after:content-[''] md:h-[24px]"
          >
            {copy.row.add}
          </button>
        </div>
      </div>
    </li>
  );
}
