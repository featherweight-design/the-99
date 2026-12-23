"use client";

import { useRef, useState } from "react";

import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { PullDeck } from "../../../lib/guided/pull-deck-ids";

/** Phone folds past this many chips: five decks and the "+ N more" chip fill three full rows of two (Hugh, 2026-12-22). */
const PHONE_SHOWN = 5;

const CHIP = "flex min-h-[44px] min-w-0 cursor-pointer items-center justify-center gap-[6px] rounded-full border border-solid px-[10px] font-mono text-[12.5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] max-md:py-[6px] max-md:leading-[1.3] md:h-[36px] md:min-h-0";
const CHIP_ON = "border-[color:var(--accent)] text-[color:var(--fg)]";
const CHIP_OFF = "border-[color:var(--border-strong)] bg-transparent text-[color:var(--fg-body)]";

/**
 * Take cards from your decks? (Hugh, 2026-12-22): the Cards step's box of the player's other decks holding cards the build could
 * take (`loadPullDecks`). A selected deck's cards count free in every buy option. Equal chips, two a row on a phone and three on
 * desktop; past six on a phone, five show with "+ N more", which shows the rest in place. Selecting is Instant: local state only.
 */
export function PullDecksBox({ decks, selected, onToggle }: { decks: readonly PullDeck[]; selected: ReadonlySet<string>; onToggle: (id: string) => void }) {
  const copy = guidedBuildCopy.sheet.cards.pull;
  const [open, setOpen] = useState(false);
  // + N more unmounts on its press: focus moves to the first deck it showed, as the sheet's other self-unmounting presses do.
  const grid = useRef<HTMLDivElement>(null);
  const showMore = () => {
    setOpen(true);
    requestAnimationFrame(() => (grid.current?.children[PHONE_SHOWN] as HTMLElement | undefined)?.focus());
  };
  const folds = !open && decks.length > PHONE_SHOWN + 1;
  return (
    <div role="group" aria-labelledby="guided-pull-q" className="flex flex-col gap-[10px] rounded-[10px] border border-solid border-[color:var(--border)] p-[14px]">
      <span id="guided-pull-q" className="text-[14px] font-semibold text-[color:var(--fg)]">{copy.q}</span>
      <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.line}</span>
      <div ref={grid} className="grid grid-cols-2 gap-[8px] md:grid-cols-3">
        {decks.map((d, i) => {
          const on = selected.has(d.id);
          return (
            <button key={d.id} type="button" role="switch" aria-checked={on} onClick={() => onToggle(d.id)}
              className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF} ${folds && i >= PHONE_SHOWN ? "hidden md:flex" : ""}`}>
              {on && <span aria-hidden className="flex-none text-[color:var(--accent-text)]">✓</span>}
              <span className="min-w-0 max-md:line-clamp-2 md:truncate">{d.name}</span>
            </button>
          );
        })}
        {folds && (
          <button type="button" onClick={showMore} className={`${CHIP} ${CHIP_OFF} text-[color:var(--fg-muted)] md:hidden`}>
            <span className="min-w-0 truncate">{copy.more(decks.length - PHONE_SHOWN)}</span>
          </button>
        )}
      </div>
    </div>
  );
}
