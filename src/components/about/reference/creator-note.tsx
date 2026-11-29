"use client";

// A note from the creator (discovery R4, board `Note`): the first-run tour and About's row open it as a dialog from `md`
// (640 wide, its text scrolling inside it) and as a sheet below. One DOM at every width. The text is `aboutCopy.pageIntro`,
// unchanged and split on its blank lines: the last paragraph is the signature, the one before it the sign-off, the rest the
// letter. Set pieces drawn over that text: a drop cap, the italic lines, the diamond rule and the pulled-out last line.
// The band's motion is CSS (`.note-*` in globals.css) and stills under reduced motion.

import { useRef, type CSSProperties } from "react";
import { aboutCopy } from "../../../lib/copy/about";
import { creatorNoteCopy } from "../../../lib/copy/discovery";
import { useDialogA11y } from "../../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../../lib/a11y/inert-page";
import { CreatorFace } from "./creator-face";
import { noteSignatureFont } from "./note-signature-font";

// Which letter paragraphs carry a set piece: the third (the questions) and the fifth (it quotes more) are italic, and the
// diamond rule follows the fourth.
const QUESTIONS = 2;
const QUOTING = 4;
const RULE_AFTER = 3;

// left, top, size, twinkle seconds, twinkle delay: the board's six, popping in 40ms apart.
const SPARKS = [
  ["14%", "22%", 6, 3.1, 0],
  ["22%", "70%", 5, 3.8, 0.7],
  ["76%", "26%", 7, 2.8, 0.3],
  ["86%", "64%", 5, 4.2, 1.1],
  ["64%", "14%", 4, 3.4, 0.5],
  ["34%", "12%", 4, 3.9, 1.4],
] as const;

const ITALIC = "font-medium italic text-[color:var(--fg)]";

function Quoted({ text }: { text: string }) {
  return (
    <>
      {text.split(/("[^"]*")/).map((part, i) =>
        part.startsWith('"') ? (
          <span key={i} className={ITALIC}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

function Rule() {
  return (
    <div aria-hidden className="my-[18px] flex items-center gap-[10px]">
      <span className="h-px flex-1 bg-[color:var(--border-strong)]" />
      <svg width="34" height="8" viewBox="0 0 34 8" fill="var(--accent)">
        <path d="M4 0 8 4 4 8 0 4z" />
        <path d="M17 0 21 4 17 8 13 4z" />
        <path d="M30 0 34 4 30 8 26 4z" />
      </svg>
      <span className="h-px flex-1 bg-[color:var(--border-strong)]" />
    </div>
  );
}

function Paw() {
  return (
    <svg
      aria-hidden
      width="58"
      height="58"
      viewBox="0 0 58 58"
      fill="var(--accent)"
      className="flex-none opacity-[0.85]"
      style={{ transform: "rotate(-16deg)" }}
    >
      <ellipse cx="29" cy="38" rx="14" ry="11.5" />
      <ellipse cx="11" cy="24" rx="5.5" ry="7.5" transform="rotate(-18 11 24)" />
      <ellipse cx="22" cy="14" rx="5.5" ry="8" transform="rotate(-6 22 14)" />
      <ellipse cx="36" cy="14" rx="5.5" ry="8" transform="rotate(6 36 14)" />
      <ellipse cx="47" cy="24" rx="5.5" ry="7.5" transform="rotate(18 47 24)" />
    </svg>
  );
}

export function NoteDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useDialogA11y(ref, onClose);
  const inertHost = useInertWhileOpen(true);
  const paragraphs = aboutCopy.pageIntro.split("\n\n");
  const signature = paragraphs.at(-1);
  const signOff = paragraphs.at(-2);
  const body = paragraphs.slice(0, -2);
  return (
    <div ref={inertHost} className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div aria-hidden className="absolute inset-0 bg-[rgba(10,8,6,0.62)]" onClick={onClose} />
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={creatorNoteCopy.title}
        data-creator-note
        className="anim-sheet-in-phone relative flex h-[min(700px,92dvh)] w-full flex-col rounded-t-[18px] border border-b-0 border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] md:h-[min(660px,90dvh)] md:w-[640px] md:rounded-[16px] md:border-b-[1px] md:border-b-[color:var(--border-strong)] md:shadow-[0_40px_100px_rgba(0,0,0,0.7)]"
      >
        <div
          data-note-band
          aria-hidden
          className="relative h-[132px] flex-none overflow-hidden rounded-t-[17px] bg-[radial-gradient(420px_180px_at_50%_70%,color-mix(in_srgb,var(--accent)_22%,transparent),transparent_70%),linear-gradient(var(--surface-inset),var(--surface-rail))] md:h-[156px] md:rounded-t-[15px]"
        >
          {SPARKS.map(([left, top, size, twinkle, delay], i) => (
            <span
              key={i}
              className="note-spark"
              style={
                {
                  left,
                  top,
                  width: size,
                  height: size,
                  "--note-spark-i": i,
                  "--note-twinkle": `${twinkle}s`,
                  "--note-twinkle-delay": `${delay}s`,
                } as CSSProperties
              }
            >
              <span />
            </span>
          ))}
          <div className="note-fan top-[18px] [--note-fan-scale:1] md:top-[20px] md:[--note-fan-scale:1.1]">
            <span className="note-card note-card-back" />
            <span className="note-card note-card-mid" />
            <span className="note-float">
              <span className="note-card note-card-front">99</span>
            </span>
          </div>
          <span className="absolute left-1/2 top-[8px] h-[4px] w-[40px] -translate-x-1/2 rounded-full bg-[color:var(--border-dashed)] md:hidden" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={creatorNoteCopy.close}
          className="absolute right-[10px] top-[10px] z-[1] flex h-[44px] w-[44px] items-center justify-center rounded-full border-0 bg-[rgba(10,8,6,0.45)] text-[18px] text-[color:var(--fg)] hover:bg-[rgba(10,8,6,0.65)]"
        >
          ✕
        </button>
        <div className="relative z-[1] -mt-[30px] flex flex-none items-start gap-[12px] border-b border-b-solid border-b-[color:var(--border)] px-[16px] pb-[14px] md:px-[28px]">
          <CreatorFace className="h-[56px] w-[56px] rounded-[13px] border-2 border-solid border-[color:var(--surface-rail)] shadow-[0_0_0_1px_var(--border-strong)] md:h-[64px] md:w-[64px]" />
          <div className="mt-[34px] flex flex-col gap-[4px] md:mt-[36px]">
            <h2 className="m-0 font-display text-[20px] font-semibold leading-[1.15] text-[color:var(--fg)] md:text-[24px]">
              {creatorNoteCopy.title}
            </h2>
            <span className="text-[13.5px] text-[color:var(--fg-muted)] md:text-[14px]">
              <b className="font-semibold text-[color:var(--fg)]">{creatorNoteCopy.byline.name}</b> · {creatorNoteCopy.byline.role}
            </span>
          </div>
        </div>
        {/* In the dialog's Tab order, so a keyboard reader can reach the letter and scroll it. */}
        <div tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto px-[16px] pb-[70px] pt-[16px] text-[14.5px] leading-[1.65] text-[color:var(--fg-body)] md:px-[28px] md:text-[15px]">
          {body.map((p, i) => {
            const pull = p.indexOf(creatorNoteCopy.pullStart);
            const text = pull >= 0 ? p.slice(0, pull).trim() : p;
            return (
              <div key={i}>
                {text && <p
                  className={`m-0 mb-[14px] ${
                    i === 0
                      ? "first-letter:float-left first-letter:pr-[8px] first-letter:font-display first-letter:text-[46px] first-letter:leading-[0.85] first-letter:text-[color:var(--accent-text)]"
                      : ""
                  } ${i === QUESTIONS ? ITALIC : ""}`}
                >
                  {i === QUOTING ? <Quoted text={text} /> : text}
                </p>}
                {i === RULE_AFTER && <Rule />}
                {pull >= 0 && (
                  <p className="m-0 mb-[14px] mt-[18px] border-y border-solid border-[color:var(--border-strong)] py-[14px] text-center font-display text-[19px] leading-[21px] text-[color:var(--fg)]">
                    {p.slice(pull).trim()}
                  </p>
                )}
              </div>
            );
          })}
          <div className="mt-[18px] flex items-end justify-between gap-[12px]">
            <div>
              <p className="m-0 italic">{signOff}</p>
              <p className={`${noteSignatureFont.className} m-0 text-[46px] font-semibold italic leading-[1] text-[color:var(--fg)]`}>{signature}</p>
              <svg aria-hidden width="120" height="12" viewBox="0 0 120 12" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round">
                <path d="M2 8c18-6 38 6 60-1s38-3 56 2" />
              </svg>
              <p className="m-0 mt-[6px] font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">
                {creatorNoteCopy.signatureRole}
              </p>
            </div>
            <Paw />
          </div>
        </div>
        {/* The drawn bottom edge: the text scrolls beneath it, and the body's foot clears it at the end. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[70px] bg-[linear-gradient(transparent,var(--surface-rail))] md:rounded-b-[16px]"
        />
      </section>
    </div>
  );
}
