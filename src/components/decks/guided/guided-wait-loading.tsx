// What `/decks/[id]` draws while it loads straight after a drafted guided build started (`?guided=building`, `landingAfterCreate`):
// the wait page's shape, as `GuidedRunPage` lays it out, so the deck never shows before the build page (Hugh, 2026-12-21, staging).
// Shapes only, as the deck's own loading screen: the page answers with the real wait in a moment.

import { GUIDED_STAGES, STAGE_SECONDS } from "../../../lib/guided/stages";
import { deckOpenLoadingCopy } from "../../../lib/copy/deck-flip";
import { BAR } from "../../ui/tile-skeleton";
import { StallWatch } from "../../shell/nav-stall";

const SUNKEN = "rounded-[10px] bg-[color:var(--surface-sunken)]";
const ROW_WIDTHS = [46, 58, 40, 52, 36];

export function GuidedWaitLoading() {
  return (
    <div data-loading-screen>
      <span role="status" className="sr-only">{deckOpenLoadingCopy.status}</span>
      <StallWatch />
      <section aria-hidden data-guided-loading className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-[14px] px-[16px] pt-[18px] pb-[24px] md:px-[24px] md:pt-[32px]">
        {/* The title line. */}
        <span className={`${BAR} h-[26px] md:h-[30px]`} style={{ width: "62%" }} />
        {/* The picks tracker: three cells. */}
        <div className={`${SUNKEN} flex gap-[4px] p-[4px]`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex min-h-[44px] flex-1 items-center gap-[8px] px-[10px] md:min-h-[40px]">
              <span className="h-[18px] w-[18px] flex-none rounded-full bg-[color:var(--surface-raised)]" />
              <span className={`${BAR} h-[10px]`} style={{ width: "60%" }} />
            </span>
          ))}
        </div>
        {/* The clock box: the clock, the bar by each step's usual share, the leave line. */}
        <div className={`${SUNKEN} flex flex-col gap-[10px] border border-solid border-[color:var(--border)] p-[12px_14px]`}>
          <span className={`${BAR} h-[12px]`} style={{ width: "34%" }} />
          <span className="flex h-[4px] w-full gap-[3px]">
            {GUIDED_STAGES.map((k) => <span key={k} className="h-full rounded-full bg-[color:var(--border)]" style={{ flex: `${STAGE_SECONDS[k]} 1 0` }} />)}
          </span>
          <span className={`${BAR} h-[10px]`} style={{ width: "78%" }} />
        </div>
        {/* The steps. */}
        <ul className="m-0 flex list-none flex-col gap-[2px] p-0">
          {GUIDED_STAGES.map((k, i) => (
            <li key={k} className="grid grid-cols-[18px_minmax(0,1fr)] items-center gap-x-[12px] py-[7px]">
              <span className="h-[18px] w-[18px] rounded-full border border-solid border-[color:var(--border)]" />
              <span className={`${BAR} h-[12px]`} style={{ width: `${ROW_WIDTHS[i % ROW_WIDTHS.length]}%` }} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
