"use client";

// The player's words, read back as removable chips before any credits are spent (guided build v2, decision 9). It draws under a
// *You wrote* quote: `Must` (hard rules code holds the build to) and `Leans toward` (soft asks the model steers by), each chip the
// filter chassis's own pill with its ×. The reading wait is a section wait (`PendingMark`), a failed read is the one error line
// (`MutationError` look) with Try again, and a removed chip can be put back until the sheet closes. Shared: the guided build's
// confirm step draws it first; Suggested Changes and Upgrade this precon take it under their own words later.
import { wordsReadCopy as copy } from "../../lib/copy/words-read";
import type { WordsChip } from "../../lib/words/rules";
import type { WordsReadState } from "../../lib/words/state";
import { FilterChipPill } from "../ui/filter-chassis";
import { PendingMark } from "../ui/pending-mark";

// R1b (Hugh): the read-back's heads must not blend with *You wrote*'s mono label. The section head is a sans semibold line in
// --fg, the row labels sans medium in --fg-muted, sentence case: three looks, one per level.
const HEAD = "m-0 font-sans text-[14px] font-semibold leading-[1.3] text-[color:var(--fg)]";
const ROW_LABEL = "font-sans text-[12px] font-medium leading-[1.3] text-[color:var(--fg-muted)] md:w-[104px] md:flex-none md:pt-[4px]";
const TEXT_PRESS = "relative cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] text-[color:var(--accent-text)] pointer-coarse:after:absolute pointer-coarse:after:-inset-[12px] pointer-coarse:after:content-['']";

function Row({ label, chips, onRemove }: { label: string; chips: readonly WordsChip[]; onRemove: (id: string) => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-col gap-[7px] md:flex-row md:gap-[10px]">
      <span className={ROW_LABEL}>{label}</span>
      <ul className="m-0 flex min-w-0 flex-1 list-none flex-wrap gap-[6px] p-0" aria-label={label}>
        {chips.map((c) => (
          <li key={c.id} className="flex">
            <FilterChipPill chip={{ key: c.id, label: c.label, removeAria: copy.removeAria(c.label), onRemove: () => onRemove(c.id) }} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WordsReadBack({ state, onRemove, onPutBack, onRetry }: {
  state: WordsReadState;
  onRemove: (chipId: string) => void;
  onPutBack: () => void;
  onRetry: () => void;
}) {
  if (state.at === "idle") return null;
  return (
    <div data-testid="words-read" className="mt-[4px] flex flex-col gap-[12px] border-0 border-t border-solid border-[color:var(--border)] pt-[12px]" aria-live="polite">
      <p className={HEAD}>{copy.head}</p>
      {state.at === "reading" && (
        <span role="status" className="flex items-center gap-[10px] text-[12.5px] text-[color:var(--fg-muted)]">
          <span className="text-[color:var(--fg-faint)]"><PendingMark /></span>
          {copy.reading}
        </span>
      )}
      {(state.at === "failed" || state.at === "skipped") && (
        <div className="flex flex-col gap-[4px]">
          <span className="flex flex-wrap items-baseline gap-x-[12px] gap-y-[4px]">
            <span role="alert" className="text-[12px] leading-[1.45]" style={{ color: "var(--warning)" }}>{state.at === "failed" ? copy.failed : copy.skipped}</span>
            {state.at === "failed" && <button type="button" onClick={onRetry} className={TEXT_PRESS}>{copy.retry}</button>}
          </span>
          <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.failedLine}</p>
        </div>
      )}
      {state.at === "read" && (() => {
        const kept = state.read.chips.filter((c) => !state.removed.includes(c.id));
        const removed = state.read.chips.filter((c) => state.removed.includes(c.id));
        return (
          <>
            {kept.length === 0 && removed.length === 0 ? (
              <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.none}</p>
            ) : (
              <>
                <Row label={copy.must} chips={kept.filter((c) => c.hard)} onRemove={onRemove} />
                <Row label={copy.leans} chips={kept.filter((c) => !c.hard)} onRemove={onRemove} />
                {kept.length > 0 && <p className="m-0 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.line}</p>}
              </>
            )}
            {removed.length > 0 && (
              <span className="flex flex-wrap items-baseline gap-x-[12px] gap-y-[4px] text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">
                <span>{copy.removed(removed.map((c) => c.label))}</span>
                <button type="button" onClick={onPutBack} className={TEXT_PRESS}>{copy.putBack}</button>
              </span>
            )}
          </>
        );
      })()}
    </div>
  );
}
