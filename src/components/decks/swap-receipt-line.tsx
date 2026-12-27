"use client";
// The receipt a take leaves, drawn from what it is handed. Split from `swap-receipt.tsx`, which holds the undo's write, so a surface
// that may reach no server action (the landing demo) draws the very row the list does.
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { SwapReceipt } from "../../lib/swaps/context";
import { MutationError } from "../ui/mutation-error";
import { waiting } from "../ui/pending-mark";
import { ROW_GAP } from "../ui/row-shell";
import { TOUCH_HIT } from "../ui/touch-hit";

const copy = swapToolsCopy.row;

/** A card row is one 34px line at every width, and so is the receipt, so the rows under it do not move when it arrives or on Undo. */
export function SwapReceiptLine({ receipt, busy = false, refused = false, onUndo }: { receipt: SwapReceipt; busy?: boolean; refused?: boolean; onUndo: () => void }) {
  const text =
    receipt.cutLeft > 0 ? copy.receiptOneCopy(receipt.add)
    : receipt.free ? copy.receiptFree(receipt.cut, receipt.add)
    : copy.receipt(receipt.cut, receipt.add);

  return (
    <div data-testid="swap-receipt" data-swap-id={receipt.swapId}>
      <div
        className={`flex items-center ${ROW_GAP} min-h-[34px] px-[9px] py-[7px] rounded-[7px] border border-dashed border-[color:var(--border-strong)]`}
        style={{ background: "var(--surface-sunken)" }}
      >
        <span aria-hidden="true" className="flex-none w-[8px] h-[8px]" />
        {/* A label on a bare span is discarded, so the sentence is spoken in its place. */}
        <span
          aria-hidden="true"
          className="flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-[11.5px]"
          style={{ color: "var(--fg-locked)" }}
        >
          {text}
        </span>
        <span className="sr-only">{copy.receiptAria(receipt.cut, receipt.add)}</span>
        <button
          type="button"
          onClick={busy ? undefined : onUndo}
          {...waiting(busy)}
          aria-label={copy.undoSwapAria(receipt.cut, receipt.add)}
          className={`flex-none inline px-0 text-[12.5px] leading-[1.4] [border-bottom:1px_solid_var(--accent-shadow)] ${TOUCH_HIT} font-semibold bg-transparent border-0 cursor-pointer aria-disabled:cursor-default text-[color:var(--accent-text)]`}
        >
          {copy.undoSwap}
        </button>
      </div>
      {refused ? <MutationError message={swapToolsCopy.sheet.undoRefused} /> : null}
    </div>
  );
}
