"use client";

// The pass sheet's frame, on its own so a list that borrows it (a role's cards, the combos list, the guided build's result, which the
// signed-out landing demo draws) does not bring the pass sheet's Undo and its server action with it.
import { topOffCopy } from "../../lib/copy/top-off";
import { PrimaryButton } from "../ui/button";
import { ModalChrome, type SheetBack } from "./receipt-modal";

// `.sf`: two even presses on the phone at the 44px floor; at 1300 Undo left, Done right, 38px tall.
export const FOOT_BUTTON_BASE =
  "inline-flex items-center justify-center h-[44px] md:h-[38px] rounded-[9px] px-[18px] font-sans text-[13.5px] font-semibold whitespace-nowrap";

/**
 * The pass sheet's frame (`Pass Sheet.dc.html` `.bs`/`.md`): `ModalChrome` with the `.hd2` head
 * (eyebrow, title, lead), the body as given, and the `.sf` foot (an optional Undo or note, then
 * Done). Shared with the combos-one-piece-away list (`combos-close-sheet.tsx`), which adds the 900
 * modal and one held height.
 */
export function SheetFrame({
  eyebrow,
  title,
  lead,
  closeLabel,
  onClose,
  undo,
  note,
  width = 600,
  fit = false,
  hold = false,
  tallest,
  doneLabel = topOffCopy.ledger.sheetDone,
  done = true,
  back,
  backLabel,
  backKind,
  children,
}: {
  eyebrow: string;
  title: string;
  lead: React.ReactNode;
  closeLabel: string;
  onClose: () => void;
  undo?: React.ReactNode;
  /** A line of words in Undo's place when the sheet has no Undo: centred above Done at 390, at the left where Undo
   *  stands from md. Not a press. */
  note?: string;
  width?: 600 | 900;
  /** The phone sheet sizes to its rows (`ModalChrome`'s `fit`). */
  fit?: boolean;
  /** One height from open to close (`ModalChrome`'s `hold`). */
  hold?: boolean;
  /** Its rows can leave: keep the height it opened at (`ModalChrome`'s `tallest`). */
  tallest?: true;
  doneLabel?: string;
  /** False for a list with nothing to finish (a role's cards): no foot, the sheet closes by its ✕, its handle or a swipe. */
  done?: boolean;
  /** A body pushed inside the sheet: the header is its way back (`ModalChrome`'s `back`), and Done goes. */
  back?: SheetBack;
  /** What a card stacked on the sheet calls it, where that is not the eyebrow (a pushed body's own name). */
  backLabel?: string;
  /** The short kind a card stacked on the sheet goes back to (`combo`, `top-off`): `← Back to {kind}`. Absent, `← Back`. */
  backKind?: string;
  children: React.ReactNode;
}) {
  return (
    <ModalChrome
      eyebrow={eyebrow}
      title={title}
      lead={lead}
      // Fixed on the eyebrow: a title that moved with the count would re-register the sheet under
      // an open card. The card's pill reads `← Back to top-off` at both widths; its aria-label carries the eyebrow.
      backLabel={backLabel ?? eyebrow}
      backKind={backKind}
      closeLabel={closeLabel}
      onClose={onClose}
      width={width}
      fit={fit}
      hold={hold}
      tallest={tallest}
      ground="var(--surface)"
      back={back}
      foot={back || !done ? undefined : (
        <div
          className={`flex items-center gap-[8px] px-[14px] pt-[12px] pb-[26px] md:px-[16px] md:pb-[14px] [border-top:1px_solid_var(--border)] ${
            note ? "flex-col md:flex-row" : "flex-wrap"
          }`}
        >
          {undo}
          {note ? <p className="m-0 text-center font-mono text-[11px] text-[color:var(--fg-faint)] md:text-left">{note}</p> : null}
          <PrimaryButton onClick={onClose} className={`${note ? "w-full md:w-auto" : "flex-1 md:flex-none"} ${FOOT_BUTTON_BASE} md:ml-auto`}>
            {doneLabel}
          </PrimaryButton>
        </div>
      )}
    >
      {children}
    </ModalChrome>
  );
}
