// What `/decks/[id]` draws while it loads a deck whose drafted guided build is going (`?guided=building`: `landingAfterCreate`,
// `deckOpenHref`): the wait page's shape, as `GuidedRunPage` lays it out when the run has just begun, so the deck never shows before
// the build page (Hugh, 2026-12-21, staging). Shapes only, as the deck's own loading screen: the page answers with the real wait in a
// moment. Each shape sits in a line box of the real text's height, so every block lands where the wait draws it (Hugh, 2026-12-21:
// loading states line up with the screen they become). Measured against `GuidedRunPage` at 390 and 1300 wide.

import { GUIDED_STAGES, STAGE_SECONDS } from "../../../lib/guided/stages";
import { deckOpenLoadingCopy } from "../../../lib/copy/deck-flip";
import { BAR } from "../../ui/tile-skeleton";
import { StallWatch } from "../../shell/nav-stall";

const SUNKEN = "rounded-[10px] bg-[color:var(--surface-sunken)]";
const ROW_WIDTHS = [46, 58, 40, 52, 36];
/** A line box of the real line's height, with its shape centred in it. */
const LINE = "flex items-center";

/** `watch` is off in the press overlay, which the navigation provider already watches (as `LoadingScreen watch={false}`). */
export function GuidedWaitLoading({ watch = true }: { watch?: boolean }) {
  return (
    <div data-loading-screen>
      {watch && <span role="status" className="sr-only">{deckOpenLoadingCopy.status}</span>}
      {watch && <StallWatch />}
      <section aria-hidden data-guided-loading className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-[14px] px-[16px] pt-[18px] pb-[24px] md:px-[24px] md:pt-[32px]">
        {/* The title: one line of the page's h1 (24px, 28px wide). */}
        <span className={`${LINE} h-[36px] md:h-[42px]`}><span className={`${BAR} h-[22px] md:h-[26px]`} style={{ width: "62%" }} /></span>
        {/* The picks tracker: three cells, each a label over the pick. */}
        <div className={`${SUNKEN} flex gap-[4px] p-[4px]`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex h-[46px] flex-1 items-center gap-[8px] px-[10px]">
              <span className="h-[18px] w-[18px] flex-none rounded-full bg-[color:var(--surface-raised)]" />
              <span className="flex min-w-0 flex-1 flex-col gap-[6px]">
                <span className={`${BAR} h-[7px]`} style={{ width: "50%" }} />
                <span className={`${BAR} h-[10px]`} style={{ width: "75%" }} />
              </span>
            </span>
          ))}
        </div>
        {/* The clock box: the clock line, the bar by each step's usual share, the leave line (three lines on a phone, two wider). */}
        <div className={`${SUNKEN} flex flex-col gap-[10px] border border-solid border-[color:var(--border)] p-[12px_14px]`}>
          <span className={`${LINE} h-[20px]`}><span className={`${BAR} h-[12px]`} style={{ width: "34%" }} /></span>
          <span className="flex h-[4px] w-full gap-[3px]">
            {GUIDED_STAGES.map((k) => <span key={k} className="h-full rounded-full bg-[color:var(--border)]" style={{ flex: `${STAGE_SECONDS[k]} 1 0` }} />)}
          </span>
          <span className="flex flex-col">
            {["92%", "86%", "40%"].map((w, i) => (
              <span key={w} className={`${LINE} h-[19px] ${i === 2 ? "md:hidden" : ""}`}><span className={`${BAR} h-[10px]`} style={{ width: w }} /></span>
            ))}
          </span>
        </div>
        {/* The steps: the first is the one running, with its why line under it. */}
        <ul className="m-0 flex list-none flex-col gap-[2px] p-0">
          {GUIDED_STAGES.map((k, i) => (
            <li key={k} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-[12px] gap-y-[2px] py-[7px]">
              <span className="mt-[1px] h-[18px] w-[18px] rounded-full border border-solid border-[color:var(--border)]" />
              <span className={`${LINE} h-[19px]`}><span className={`${BAR} h-[12px]`} style={{ width: `${ROW_WIDTHS[i % ROW_WIDTHS.length]}%` }} /></span>
              {/* The why line: two lines on a phone, one wider. */}
              {i === 0 && <span className={`${LINE} col-start-2 h-[18px]`}><span className={`${BAR} h-[9px]`} style={{ width: "90%" }} /></span>}
              {i === 0 && <span className={`${LINE} col-start-2 h-[16px] md:hidden`}><span className={`${BAR} h-[9px]`} style={{ width: "40%" }} /></span>}
            </li>
          ))}
        </ul>
        {/* The held-credits line under the steps: two lines on a phone, one wider. */}
        <span className="flex flex-col">
          <span className={`${LINE} h-[16px]`}><span className={`${BAR} h-[8px]`} style={{ width: "48%" }} /></span>
          <span className={`${LINE} h-[16px] md:hidden`}><span className={`${BAR} h-[8px]`} style={{ width: "30%" }} /></span>
        </span>
      </section>
    </div>
  );
}
