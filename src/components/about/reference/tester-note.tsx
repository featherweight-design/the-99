"use client";

// The card-shop tester's thank-you note (flyer trial addendum): a creator-note frame (sheet below `md`, 640 dialog from
// `md`) with the pack band, a letter that scrolls under a fixed foot bar, and one button. It opens in Home's first paint,
// before the first-run tour. As a dialog it holds the scroll lock the tour already waits on, so the tour opens
// `ARRIVE_MS` after the note closes, by the button, ✕, Esc or the scrim. The spend (`tester_note_seen_at`, written once)
// runs as it opens; a tab that loses the claim closes it.

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { testerNoteCopy } from "../../../lib/copy/tester-note";
import { useDialogA11y } from "../../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../../lib/a11y/inert-page";
import { captureClientError } from "../../../lib/sentry/capture-client";
import { spendTesterNoteAction } from "../../../app/tester-note-actions";
import { FLOOR_DESKTOP, FLOOR_PHONE } from "../../ui/held-height";
import { CreatorFace } from "./creator-face";
import { noteSignatureFont } from "./note-signature-font";
import { ITALIC, Paw } from "./note-parts";
import { PackBand } from "./pack-band";
import { SheetGrabber } from "../../ui/sheet-grabber";
import { useSheetDrag } from "../../ui/sheet-drag";

/**
 * `tourDue`: the first-run tour is still owed, so the button leads into it. `preview`: an admin's on-demand look
 * (`?preview=tester-note`): nothing is spent, so closing it only closes it.
 */
export function TesterNote({ tourDue, preview = false }: { tourDue: boolean; preview?: boolean }) {
  const [open, setOpen] = useState(true);
  const spent = useRef(false);
  useEffect(() => {
    if (spent.current || preview) return;
    spent.current = true;
    spendTesterNoteAction()
      .then((answer) => {
        if (!answer.claimed) setOpen(false);
      })
      .catch((e) => captureClientError("discovery.tester-note-spend", e));
  }, [preview]);
  if (!open) return null;
  return <NoteBody letter={testerNoteCopy} button={tourDue ? testerNoteCopy.start : testerNoteCopy.done} onClose={() => setOpen(false)} />;
}

/** A letter from Hugh in the note's frame. `questionsAt` sets one paragraph in italics; `factsAt` puts `facts` after one. */
export type NoteLetter = {
  title: string;
  byline: { name: string; role: string };
  paragraphs: readonly string[];
  questionsAt?: number;
  factsAt?: number;
  signOff: string;
  signature: string;
  close: string;
  pack: { line1: string; line2: string; numeral: string };
};

/** The frame both notes share: the tester's thank-you and the launch note. */
export function NoteBody({ letter, button, facts = null, onClose }: { letter: NoteLetter; button: string; facts?: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useDialogA11y(ref, onClose);
  const drag = useSheetDrag(true, onClose);
  const inertHost = useInertWhileOpen(true);
  return (
    <div ref={inertHost} className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div aria-hidden className="absolute inset-0 bg-[rgba(10,8,6,0.62)]" onClick={onClose} />
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={letter.title}
        data-tester-note
        className={`anim-sheet-in-phone relative flex ${FLOOR_PHONE} ${FLOOR_DESKTOP} max-h-[92dvh] w-full flex-col rounded-t-[18px] border border-b-0 border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] md:max-h-[90dvh] md:w-[640px] md:rounded-[16px] md:border-b-[1px] md:border-b-[color:var(--border-strong)] md:shadow-[0_40px_100px_rgba(0,0,0,0.7)]`}
        style={drag.style}
      >
        <div data-note-band className="relative h-[132px] flex-none overflow-hidden rounded-t-[17px] md:h-[156px] md:rounded-t-[15px]">
          <PackBand pack={letter.pack} />
          <SheetGrabber handlers={drag.handle} className="absolute inset-x-0 top-0 z-[1] touch-none cursor-grab pt-[8px] pb-[20px]" barClassName="mb-0 bg-[color:var(--border-dashed)]" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={letter.close}
          className="absolute right-[10px] top-[10px] z-[2] flex h-[44px] w-[44px] items-center justify-center rounded-full border-0 bg-[rgba(10,8,6,0.45)] text-[18px] text-[color:var(--fg)] hover:bg-[rgba(10,8,6,0.65)]"
        >
          ✕
        </button>
        <div className="relative z-[1] -mt-[30px] flex flex-none items-start gap-[12px] border-b border-b-solid border-b-[color:var(--border)] px-[16px] pb-[14px] md:px-[28px]">
          <CreatorFace className="h-[56px] w-[56px] rounded-[13px] border-2 border-solid border-[color:var(--surface-rail)] shadow-[0_0_0_1px_var(--border-strong)] md:h-[64px] md:w-[64px]" />
          <div className="mt-[34px] flex flex-col gap-[4px] md:mt-[36px]">
            <h2 className="m-0 font-display text-[20px] font-semibold leading-[1.15] text-[color:var(--fg)] md:text-[24px]">
              {letter.title}
            </h2>
            <span className="text-[13.5px] text-[color:var(--fg-muted)] md:text-[14px]">
              <b className="font-semibold text-[color:var(--fg)]">{letter.byline.name}</b> · {letter.byline.role}
            </span>
          </div>
        </div>
        {/* In the dialog's Tab order, so a keyboard reader can reach the letter and scroll it. */}
        <div
          tabIndex={0}
          className="relative min-h-0 flex-1 overflow-y-auto px-[16px] pb-[8px] pt-[16px] text-[14.5px] leading-[1.65] text-[color:var(--fg-body)] md:px-[28px] md:text-[15px]"
        >
          {letter.paragraphs.map((p, i) => (
            <Fragment key={i}>
            <p
              className={`m-0 mb-[14px] ${
                i === 0
                  ? "first-letter:float-left first-letter:pr-[8px] first-letter:font-display first-letter:text-[46px] first-letter:leading-[0.85] first-letter:text-[color:var(--accent-text)]"
                  : ""
              } ${i === letter.questionsAt ? ITALIC : ""}`}
            >
              {p}
            </p>
            {i === letter.factsAt && facts}
            </Fragment>
          ))}
          <div className="mt-[18px] flex items-end justify-between gap-[12px]">
            <div>
              <p className="m-0 italic">{letter.signOff}</p>
              <p className={`${noteSignatureFont.className} m-0 text-[46px] font-semibold italic leading-[1] text-[color:var(--fg)]`}>
                {letter.signature}
              </p>
              <svg aria-hidden width="120" height="12" viewBox="0 0 120 12" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
                <path d="M2 8c18-6 38 6 60-1s38-3 56 2" />
              </svg>
            </div>
            <Paw />
          </div>
        </div>
        <div className="flex-none border-t border-t-solid border-t-[color:var(--border)] px-[16px] py-[14px] md:flex md:justify-end md:px-[28px]">
          <button
            type="button"
            onClick={onClose}
            data-tester-note-button
            className="h-[48px] w-full rounded-[12px] border-0 bg-[color:var(--accent)] px-[22px] text-[16px] font-semibold text-[color:var(--bg)] md:h-[44px] md:w-auto md:rounded-[10px]"
          >
            {button}
          </button>
        </div>
      </section>
    </div>
  );
}
