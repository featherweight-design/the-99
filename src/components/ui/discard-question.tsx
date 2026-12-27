"use client";

import { useId, useRef } from "react";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import { FLOOR_PHONE } from "./held-height";
import { useSheetDrag } from "./sheet-drag";
import { GRAB_AREA, SheetGrabber } from "./sheet-grabber";

/**
 * "Discard this?", asked over a form that holds typed work: the look of the Add cards and Edit copies sheets' own
 * question, as a dialog of its own for a form that has no sheet to draw it inside. Mount it while the question stands.
 * Escape, Back, the scrim and a swipe all keep the work.
 */
export function DiscardQuestion({
  title,
  body,
  discardLabel,
  keepLabel,
  onDiscard,
  onKeep,
}: {
  title: string;
  body: string;
  discardLabel: string;
  keepLabel: string;
  onDiscard: () => void;
  onKeep: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  useDialogA11y(ref, onKeep, { initialFocusRef: keepRef });
  const inertRef = useInertWhileOpen(true);
  const drag = useSheetDrag(true, onKeep);
  return (
    <div
      ref={inertRef}
      role="presentation"
      onClick={onKeep}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_72%,transparent)] md:items-center"
    >
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        onClick={(e) => e.stopPropagation()}
        className={`anim-sheet-in-phone flex w-full ${FLOOR_PHONE} max-h-[calc(100dvh-32px)] flex-col rounded-t-[16px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] p-[20px] text-left md:w-[360px] md:rounded-[12px]`}
        style={drag.style}
      >
        <SheetGrabber handlers={drag.handle} className={`${GRAB_AREA} -mt-[20px]`} barClassName="mb-[10px]" />
        <p id={`${id}-title`} className="m-0 font-display text-[17px] font-semibold text-[color:var(--fg)]">{title}</p>
        <p id={`${id}-body`} className="mb-0 mt-[8px] text-[13.5px] text-[color:var(--fg-body)]">{body}</p>
        <div className="mt-auto flex gap-[10px] pt-[16px]">
          <button
            type="button"
            onClick={onDiscard}
            className="min-h-[44px] flex-1 cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent text-[14px] text-[color:var(--fg)]"
          >
            {discardLabel}
          </button>
          <button
            ref={keepRef}
            type="button"
            onClick={onKeep}
            className="min-h-[44px] flex-1 cursor-pointer rounded-[8px] border-0 bg-[color:var(--fg)] text-[14px] font-semibold text-[color:var(--bg)]"
          >
            {keepLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
