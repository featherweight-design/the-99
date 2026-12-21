"use client";

// Combos one piece away, the list (combos close R1, calls 2 and 3; `The-List.dc.html`): a sheet at
// 390 and a 900 modal at 1300, in the pass sheet's frame (`SheetFrame`). Grouped You own it (a spare,
// then a copy in another deck) and To buy (cheapest first, unpriced last), in the order the read
// ranked them (`rankNearCombos`: spare, elsewhere, priced buy, unpriced buy), so grouping is a split
// and never a re-sort. A group with no rows is not drawn.
//
// UI-2 (call 4, R1b; `How-It-Works.dc.html`): a row opens its combo INSIDE this sheet, the shipped
// combo body (`ComboBody`) under a `← N combos` bar, at 760 from md where the list is 900. The one
// other control inside a row is the other deck's name, a link, which is why the row is a plain
// container and not a button: a link may not sit inside a button. Its press is the chevron, a real
// button a keyboard reaches; a pointer press anywhere else on the row (but the link) is the same press.
//
// The combo is a view of this one dialog, not a second one: Escape and the browser's Back close the
// sheet as they always did (the dialog owns one history entry, and a second for the combo would have
// to be unwound by every way out). `← N combos` is the way back to the list, at its scroll position.

import { useCardDetail } from "../cards/card-detail-provider";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { addCardToDeck } from "../../app/decks/actions";
import { nearComboModal } from "../../lib/bracket/combo-modal";
import { DECK_ADD_FALLBACK_MESSAGE } from "../../lib/decks/mutation-result";
import { GhostButton } from "../ui/button";
import { waiting } from "../ui/pending-mark";
import { MutationError } from "../ui/mutation-error";
import { useAddOptimisticCard } from "./optimistic-deck";
import { ComboBody, type FindingArt } from "./receipt-modal";
import { useDeckMutation } from "./use-deck-mutation";

import { combosCloseCopy } from "../../lib/copy/combos-close";
import type { NearCombo, NearCombos } from "../../lib/combos/near-combos";
import { producesInfiniteTurns } from "../../lib/spellbook/combo-features";
import { CardFactMark } from "../cards/card-fact-mark";
import { FactTooltip } from "../cards/fact-tooltip";
import { ComboGlyph } from "../cards/combo-glyph";
import { SheetFrame } from "./pass-sheet";
import { MissingPieceWhereLine } from "./combo-where-line";
import { captureEngagement } from "../../lib/analytics/posthog";
import { cardSheetCopy } from "../../lib/copy/card-carousel";

const copy = combosCloseCopy.sheet;
const detailCopy = combosCloseCopy.detail;

const buyCents = (c: NearCombo) => (c.missing.where.kind === "buy" ? c.missing.where.cents : null);

/** A combo's pieces, held first and the missing one last, each part in the read's order. */
export function heldFirst<P extends { held: boolean }>(pieces: readonly P[]): P[] {
  return [...pieces.filter((p) => p.held), ...pieces.filter((p) => !p.held)];
}

/**
 * Split the ranked list into the sheet's two groups. You own it keeps the read's order (spares, then a
 * copy in another deck). To buy is strictly cheapest first, an unpriced card last: the read leads each
 * bucket with one combo per outcome, which can put a $10 combo ahead of a $2 one, and this group is
 * drawn as a price list. Ties keep the read's order (the sort is stable).
 */
export function groupNearCombos(combos: readonly NearCombo[]): { own: NearCombo[]; buy: NearCombo[] } {
  const price = (c: NearCombo) => buyCents(c) ?? Number.POSITIVE_INFINITY;
  return {
    own: combos.filter((c) => c.missing.where.kind !== "buy"),
    buy: combos.filter((c) => c.missing.where.kind === "buy").sort((a, b) => price(a) - price(b)),
  };
}

export function CombosCloseSheet({
  nearCombos,
  deckId,
  deckName,
  commanderOracleIds,
  art,
  onClose,
}: {
  nearCombos: NearCombos;
  /** The deck an Add adds to. */
  deckId: string;
  deckName: string;
  /** The deck's commanders: a held piece among them carries the `commander` tag. */
  commanderOracleIds: readonly string[];
  /** The deck's own rows' names and art (`findingArt`): every held piece is one of them. */
  art: FindingArt;
  onClose: () => void;
}) {
  // The count is the read's `total`, the same figure the segment states (one count, two places).
  const n = nearCombos.total;
  const { own, buy } = groupNearCombos(nearCombos.combos);
  // The combo pushed over the list, held as the reader opened it. A refreshed read updates it while it
  // still lists it and never takes it away: the sheet NEVER navigates on its own while the reader is on
  // a combo (review rounds 1 to 4 on this file: every automatic step under a stacked card's dialog
  // stranded focus). The reader leaves a combo by Back, or Add returns them when nothing is over it.
  const [openCombo, setOpenCombo] = useState<NearCombo | null>(null);
  const live = openCombo ? (nearCombos.combos.find((c) => c.variantId === openCombo.variantId) ?? null) : null;
  const open = openCombo ? (live ?? openCombo) : null;
  const openId = open?.variantId ?? null;
  // Combos whose piece this visit added: their Add is spent even when the read still lists them.
  const [addedIds, setAddedIds] = useState<ReadonlySet<string>>(() => new Set());

  const listRef = useRef<HTMLDivElement>(null);
  // Where the list stood, and the row that was pressed, so the way back lands on both.
  const left = useRef<{ scrollTop: number; variantId: string } | null>(null);
  const scroller = () => listRef.current?.parentElement ?? null;

  const push = (variantId: string) => {
    left.current = { scrollTop: scroller()?.scrollTop ?? 0, variantId };
    setOpenCombo(nearCombos.combos.find((c) => c.variantId === variantId) ?? null);
  };
  const pop = () => setOpenCombo(null);
  // An Add answers for ITS combo only (a reader who went back and opened another keeps it), and it
  // returns to the list only when no card is over the combo or on its way (a plate's card shown or
  // still loading): otherwise the reader stays on the combo, its Add spent, until they go back.
  const { openOracleId, pendingOracleId } = useCardDetail();
  const cardOver = openOracleId !== null || pendingOracleId !== null;
  const cardOverRef = useRef(cardOver);
  useLayoutEffect(() => {
    cardOverRef.current = cardOver;
  }, [cardOver]);
  const added = (variantId: string) => {
    setAddedIds((prev) => new Set(prev).add(variantId));
    if (cardOverRef.current) return;
    setOpenCombo((current) => (current?.variantId === variantId ? null : current));
  };

  // There is no empty sheet (R1b): with none left, it closes once the reader is on the list.
  const none = nearCombos.total === 0;
  useEffect(() => {
    if (none && openId === null) onClose();
  }, [none, openId, onClose]);

  // The list stays mounted (hidden) under the combo, so going back restores its scroll and puts focus
  // on the row's press. Layout, so neither the combo nor the list paints at the other's position first.
  const shown = open?.variantId ?? null;
  useLayoutEffect(() => {
    const el = scroller();
    if (shown !== null) {
      if (el) el.scrollTop = 0;
      listRef.current?.closest('[role="dialog"]')?.querySelector<HTMLButtonElement>("[data-sheet-back]")?.focus();
      return;
    }
    const was = left.current;
    if (!was) return;
    left.current = null;
    if (el) el.scrollTop = was.scrollTop;
    const row = listRef.current?.querySelector<HTMLButtonElement>(`[data-combo-row="${CSS.escape(was.variantId)}"] [data-combo-press]`);
    // The pressed row's combo may have been added (its row is gone): the list's first row stands in.
    (row ?? listRef.current?.querySelector<HTMLButtonElement>("[data-combo-press]"))?.focus({ preventScroll: true });
  }, [shown]);

  // A revalidation can remove the focused row after the way back (an Add whose read lands late): focus
  // would fall to the page under the dialog. Only then, and only while the list is showing, it goes to
  // the list's first row, so no control or stacked card the reader has since moved to loses focus.
  const rowIds = nearCombos.combos.map((c) => c.variantId).join("|");
  const seenRows = useRef(rowIds);
  useEffect(() => {
    // Not on mount, where the dialog places its own first focus: only when the rows change.
    if (seenRows.current === rowIds) return;
    seenRows.current = rowIds;
    if (shown !== null) return;
    const list = listRef.current;
    if (!list || (document.activeElement && document.activeElement !== document.body)) return;
    list.querySelector<HTMLButtonElement>("[data-combo-press]")?.focus({ preventScroll: true });
  }, [rowIds, shown]);

  // One order for the combo everywhere it is named (title, plates, a stacked card's back label):
  // what you have, then what it needs. The read sorts pieces by name.
  const ordered = open ? heldFirst(open.pieces) : [];
  const names = ordered.map((p) => art.get(p.oracleId)?.name ?? p.name);
  return (
    <SheetFrame
      eyebrow={copy.eyebrow}
      title={open ? detailCopy.name(names) : copy.title(n)}
      lead={copy.lead(n, deckName)}
      closeLabel={copy.closeAria}
      onClose={onClose}
      // One size for the list and the combo pushed in it (docs/agents/sheet-height.md, S1 and S5).
      width={900}
      hold
      doneLabel={copy.done}
      back={open ? { label: detailCopy.back(n), aria: detailCopy.backAria(n), onBack: pop } : undefined}
      // A card stacked on the combo goes back to the combo (`← Avatar Aang + Searing Touch`).
      backLabel={open ? detailCopy.name(names) : undefined}
      backKind={open ? cardSheetCopy.back.kinds.combo : undefined}
    >
      {/* `.oa` */}
      <div ref={listRef} hidden={open !== null} className="flex flex-col gap-[6px] px-[12px] pt-[10px] pb-[12px]" data-combos-close-list>
        <Group label={copy.groups.own} combos={own} first commanderOracleIds={commanderOracleIds} onOpen={push} />
        <Group label={copy.groups.buy} combos={buy} first={own.length === 0} commanderOracleIds={commanderOracleIds} onOpen={push} />
        <p className="m-0 px-[4px] pt-[4px] font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.foot}</p>
      </div>
      {open ? <ComboDetail key={open.variantId} combo={open} deckId={deckId} art={art} spent={addedIds.has(open.variantId)} onAdded={() => added(open.variantId)} /> : null}
    </SheetFrame>
  );
}

/**
 * The combo, pushed (`How-It-Works.dc.html` `.cbd`, `.cft`): the shipped combo body, each plate saying
 * where its piece is, the missing one outlined, and Add for the missing card bottom right. Add is
 * offered wherever the card is, a spare, another deck's or one to buy, as the handoff draws it: the
 * plate already says which.
 */
function ComboDetail({
  combo,
  deckId,
  art,
  spent,
  onAdded,
}: {
  combo: NearCombo;
  deckId: string;
  art: FindingArt;
  /** This visit already added the piece: Add takes no second press. */
  spent: boolean;
  onAdded: () => void;
}) {
  const { missing } = combo;
  // The held pieces draw the deck's own art and printed names; the missing one, the catalog's.
  const plates: FindingArt = new Map([...art, [missing.oracleId, { name: missing.name, imageUri: missing.card?.imageUri ?? null }]]);
  const { isPending, error, run } = useDeckMutation(false, DECK_ADD_FALLBACK_MESSAGE);
  const addOptimisticCard = useAddOptimisticCard();
  const card = missing.card;

  function add() {
    run(
      async () => {
        const outcome = await addCardToDeck(deckId, missing.oracleId);
        // Back to the list once the server has it: the revalidated read drops the row and the count.
        if (!outcome || outcome.ok) {
          captureEngagement("deck_card_added", { via: "combo" });
          onAdded();
        }
        return outcome;
      },
      card
        ? () =>
            addOptimisticCard({
              oracleId: missing.oracleId,
              name: missing.name,
              typeLine: card.typeLine,
              cardTypeGroup: card.cardTypeGroup,
              role: card.role,
              cmc: card.cmc,
              owned: missing.where.kind !== "buy",
              quantity: 1,
              auto: false,
              printedName: null,
              printedSetCode: null,
              printedCollectorNumber: null,
              manaCost: card.manaCost,
              imageUri: card.imageUri,
            })
        : undefined,
    );
  }

  return (
    <div
      data-combo-detail={combo.variantId}
      // The sheet holds its height, so the combo fills it and its foot (the Add) stays at the bottom.
      className="flex grow flex-col [&>section]:flex [&>section]:grow [&>section]:flex-col [&_[data-combo-foot]]:mt-auto"
    >
      <ComboBody
        // Held pieces first, the missing one last (the board's plates and title read "what you have + what it needs").
        combo={nearComboModal({ ...combo, pieces: heldFirst(combo.pieces) })}
        art={plates}
        oneAway={{
          platesInert: isPending,
          missingOracleId: missing.oracleId,
          where: (oracleId) =>
            oracleId === missing.oracleId ? (
              <MissingPieceWhereLine where={missing.where} on="plate" />
            ) : (
              <MissingPieceWhereLine where={{ kind: "inDeck" }} on="plate" />
            ),
          action: (
            <>
              {/* `.addb`: 44 tall on the phone, 36 from md, the pending treatment the Consider tile's Add has. */}
              <GhostButton
                onClick={() => {
                  if (!isPending) add();
                }}
                disabled={spent}
                {...waiting(isPending)}
                className="h-[44px] md:h-[36px] min-h-0 md:min-h-0 rounded-[9px] px-[18px] text-[13.5px] font-semibold disabled:opacity-50"
              >
                {detailCopy.add(missing.name)}
              </GhostButton>
              {error ? <MutationError message={error} /> : null}
            </>
          ),
        }}
      />
    </div>
  );
}

function Group({
  label,
  combos,
  first,
  commanderOracleIds,
  onOpen,
}: {
  label: string;
  combos: NearCombo[];
  first: boolean;
  commanderOracleIds: readonly string[];
  onOpen: (variantId: string) => void;
}) {
  if (combos.length === 0) return null;
  return (
    <>
      {/* `.oa h5`: 13px sans, its count in faint mono. */}
      <h3
        data-combos-close-group={label}
        className={`m-0 ml-[2px] mb-[2px] flex items-baseline gap-[8px] font-sans text-[13px] font-semibold text-[color:var(--fg)] ${first ? "" : "mt-[8px]"}`}
      >
        {label}
        <span className="font-mono text-[10.5px] font-normal text-[color:var(--fg-faint)]">{combos.length}</span>
      </h3>
      {combos.map((c) => (
        <ComboRow key={c.variantId} combo={c} commanderOracleIds={commanderOracleIds} onOpen={onOpen} />
      ))}
    </>
  );
}

/**
 * `.or` at 390 (marks, then the missing card over `with`, the where-line and what it does, then the
 * chevron) and `.md2 .or` from lg (1024): one line, columns aligned (marks 38, the name, `with` taking the
 * rest at least 200, where 190, what it does 190 right-aligned), at least 44 tall. One subtree, two
 * layouts. One line waits for lg, not md: from 768 the modal is narrower than its 900, and the
 * fixed columns (with-line 200, where 190, what it does 190) left the name a few pixels. The name
 * may truncate at lg (the mock holds it `flex: none`): a long name with `with` at
 * its 200 floor would otherwise push the where column out of line with the rows around it.
 */
function ComboRow({
  combo,
  commanderOracleIds,
  onOpen,
}: {
  combo: NearCombo;
  commanderOracleIds: readonly string[];
  onOpen: (variantId: string) => void;
}) {
  const held = combo.pieces.filter((p) => p.held && p.oracleId !== combo.missing.oracleId);
  return (
    <div
      data-combo-row={combo.variantId}
      data-where={combo.missing.where.kind}
      // A pointer press anywhere on the row but its link and its chevron button opens the combo, as
      // the chevron does. A press on the turn-again mark is part of the row and opens it too.
      onClick={(e) => {
        if ((e.target as Element).closest("a, button")) return;
        onOpen(combo.variantId);
      }}
      // `.or.press`: the 2px accent outline, 1px off the row, while its press has keyboard focus (a pointer press draws none, focus rule F1).
      className="relative flex cursor-pointer items-start gap-[10px] rounded-[9px] bg-[color:var(--surface-rail)] py-[10px] pr-[4px] pl-[11px] has-[[data-combo-press]:focus-visible]:[outline:2px_solid_var(--accent)] has-[[data-combo-press]:focus-visible]:outline-offset-1 lg:min-h-[44px] lg:items-center lg:gap-[12px] lg:py-0 lg:pr-[6px] lg:pl-[14px]"
    >
      {/* `.gl`: the lemniscate, and the turn-again mark under it (beside it from md) for a loop of turns. */}
      <span className="flex flex-none flex-col gap-[5px] pt-[2px] lg:w-[38px] lg:flex-row lg:pt-0">
        <ComboGlyph />
        {producesInfiniteTurns(combo.produces) ? (
          <FactTooltip sentence={copy.loopMark}>
            <CardFactMark fact="extraTurns" />
          </FactTooltip>
        ) : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px] lg:flex-row lg:items-baseline lg:gap-[12px]">
        <span className="min-w-0 truncate text-[14px] font-semibold text-[color:var(--fg)] lg:flex-initial lg:text-[13.5px]">
          {combo.missing.name}
        </span>
        <span className="text-[12.5px] leading-[1.4] text-[color:var(--fg-body)] lg:min-w-[200px] lg:flex-1 lg:truncate lg:whitespace-nowrap">
          {copy.with}{" "}
          {held.map((p, i) => (
            <span key={p.oracleId}>
              {i > 0 ? ", " : null}
              <b className="font-medium text-[color:var(--fg)]">{p.name}</b>
              {commanderOracleIds.includes(p.oracleId) ? (
                <span className="ml-[4px] font-mono text-[10px] text-[color:var(--fg-faint)]">{copy.commander}</span>
              ) : null}
            </span>
          ))}
        </span>
        <span className="mt-[2px] flex flex-wrap items-center gap-[8px] font-mono text-[10.5px] text-[color:var(--fg-body)] lg:mt-0 lg:flex-none lg:flex-nowrap">
          <span className="inline-flex min-w-0 max-w-full items-center gap-[7px] lg:w-[190px]" data-where-line>
            <MissingPieceWhereLine where={combo.missing.where} on="row" />
          </span>
          {combo.produces[0] ? (
            <span title={combo.produces[0]} className="font-mono text-[9px] uppercase tracking-[0.1em] text-[color:var(--fg-faint)] lg:w-[190px] lg:truncate lg:whitespace-nowrap lg:text-right">
              {combo.produces[0]}
            </span>
          ) : null}
        </span>
      </div>
      {/* The row's press: the chevron column, a real button (its own focus ring is the row's outline). */}
      <button
        type="button"
        data-combo-press
        onClick={() => onOpen(combo.variantId)}
        aria-label={copy.openAria(combo.missing.name, held.map((p) => p.name))}
        className="w-[28px] flex-none self-center cursor-pointer border-0 bg-transparent p-0 text-center text-[15px] text-[color:var(--fg-faint)] outline-none"
      >
        <span aria-hidden>›</span>
      </button>
    </div>
  );
}
