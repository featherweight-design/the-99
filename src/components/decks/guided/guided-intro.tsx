"use client";

// Guided v2 How it works (addendum-guided-wait H1 to H5, proposal): what the 3 credits buy, at the top of the sheet's first step.
// Open until the player has built once or pressed Hide (an account mark, like Help me choose's intro); folded to one line after.
// Opening it again is this visit's own state: the mark never clears. Its steps are the wait's own rows, so the wait reads as the
// promise kept.
import { useState } from "react";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { ART_CROP_TRIM } from "../../ui/art-crop-trim";
import { FadingImg } from "../../ui/hydrated-art";

const copy = guidedBuildCopy.intro;

/** Help me choose's intro look (`choose-intro.tsx`), smaller: it sits inside the sheet. */
const PANEL =
  "relative rounded-[12px] border border-solid border-[color-mix(in_srgb,var(--accent)_55%,var(--border))] bg-[linear-gradient(90deg,color-mix(in_srgb,var(--accent)_10%,var(--surface)),var(--surface)_60%)]";

export function GuidedIntro({ initiallyOpen, commanderName, art, onHide }: {
  /** No mark on the account (no build yet, never hidden): drawn open. */
  initiallyOpen: boolean;
  commanderName: string;
  /** The chosen commander's art_crop (`cards.artCropUri`), read with the commander; null draws the panel without the band. */
  art: string | null;
  /** Writes the account's mark behind the fold; a failed write folds it all the same. */
  onHide: () => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  if (!open) {
    return (
      <button type="button" aria-expanded={false} aria-label={copy.foldedAria} onClick={() => setOpen(true)} data-guided-intro="folded"
        className={`${PANEL} flex min-h-[44px] w-full flex-none cursor-pointer items-center gap-[10px] p-[8px_12px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]`}>
        {art ? (
          <FadingImg src={art} alt="" aria-hidden className="h-[22px] w-[32px] flex-none rounded-[3px] object-cover" />
        ) : (
          <span aria-hidden className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border border-solid border-[color:var(--accent)] font-mono text-[11px] text-[color:var(--accent-text)]">?</span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-[1px] md:flex-row md:items-baseline md:gap-[10px]">
          <span className="text-[13.5px] font-semibold text-[color:var(--fg)]">{copy.folded}</span>
          <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{copy.foldedTail}</span>
        </span>
        <span aria-hidden className="flex-none text-[15px] text-[color:var(--fg-muted)]">›</span>
      </button>
    );
  }
  return (
    <section aria-labelledby="guided-intro-title" data-guided-intro="open" className={`${PANEL} flex-none overflow-hidden`}>
      {/* The commander's art leads, as Help me choose's example does (`choose-intro.tsx`): a 5:1 band framed toward the
          top of the crop and trimmed of its frame arc. Hide sits below it, never on the art. */}
      {art && (
        <div aria-hidden className={`${ART_CROP_TRIM.box} flex h-[64px] overflow-hidden border-b border-solid border-b-[color:var(--border)] md:h-[88px]`}>
          <FadingImg src={art} alt="" className="block w-full object-cover [object-position:50%_28%]" style={ART_CROP_TRIM.img} />
        </div>
      )}
      <div className="relative p-[14px_14px_12px] md:p-[16px_18px_14px]">
      <button type="button" onClick={() => { setOpen(false); onHide(); }}
        className="absolute top-0 right-0 flex h-[44px] min-w-[44px] cursor-pointer items-center justify-center border-0 bg-transparent px-[12px] font-mono text-[10.5px] text-[color:var(--fg-muted)] focus-visible:outline-2 focus-visible:outline-offset-[-6px] focus-visible:outline-[color:var(--accent)]">
        {copy.hide}
      </button>
      <p className="m-0 pr-[48px] font-mono text-[10.5px] uppercase tracking-[0.12em] text-[color:var(--accent-text)]">{copy.kicker}</p>
      <h3 id="guided-intro-title" className="m-0 mt-[4px] font-display text-[17px] font-bold leading-[1.25] text-[color:var(--fg)]">{copy.title}</h3>
      <ol className="m-0 mt-[12px] flex list-none flex-col gap-[10px] p-0 md:grid md:grid-cols-3 md:gap-[14px]">
        {copy.steps(commanderName).map((s, i) => (
          <li key={i} className="flex items-start gap-[10px] md:flex-col md:gap-[6px]">
            <span aria-hidden className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border border-solid border-[color:var(--accent)] font-mono text-[11px] text-[color:var(--accent-text)]">{i + 1}</span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-[1.35] text-[color:var(--fg)]">{s.title}</span>
              <span className="block text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{s.line}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-[12px] border-t border-solid border-t-[color:var(--border)] pt-[10px]">
        <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]"><span className="font-semibold text-[color:var(--fg)]">{copy.get.head}</span> {copy.get.line}</p>
        <p className="m-0 mt-[4px] font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.cost}</p>
      </div>
      </div>
    </section>
  );
}
