"use client";

// The Tuning tab while its strategy and tools are on their way (`DeckStage`): the landing's own boxes with their real
// titles, and shapes for what is not known yet, as `AnalysisSkeleton` draws its tab.

import { BandTitle, DeckBox, DeckBoxBand } from "./deck-box";
import { BAR } from "../ui/tile-skeleton";
import { PANEL } from "../social/section-panel";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import { strategyFocusCopy } from "../../lib/copy/strategy-focus";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";

/** Each box's height as the loaded landing draws it (measured, phone then desktop). */
const HEIGHT = {
  introOpen: "h-[1006px] md:h-[509px]",
  introFolded: "h-[81px] md:h-[46px]",
  strategy: "h-[462px] md:h-[334px]",
} as const;
/** Consider, Suggested changes, Mana Balance, Proposed cuts, History. */
const TILES = ["h-[122px] md:col-span-2 md:h-[112px]", "h-[145px] md:h-[118px]", "h-[122px] md:h-[118px]", "h-[100px] md:h-[112px]", "h-[100px] md:h-[112px]"];

export function TuningWaiting({ introOpen }: { introOpen: boolean }) {
  return (
    <div data-testid="tuning-waiting" className="flex flex-col gap-[12px] md:gap-[14px]">
      <p role="status" className="sr-only">{deckAnalysisCopy.panel.opening}</p>
      <div aria-hidden className="contents">
        <div className={`${PANEL} !mt-0 anim-skeleton ${introOpen ? HEIGHT.introOpen : HEIGHT.introFolded}`} />
        <DeckBox className="!mt-0">
          <DeckBoxBand as="span" title={strategyFocusCopy.heading} />
          <div className={`anim-skeleton flex ${HEIGHT.strategy} flex-col items-center justify-center gap-[20px] px-[16px] md:flex-row md:gap-[40px]`}>
            <span className="block h-[150px] w-[150px] flex-none rounded-full border-[14px] border-solid border-[color:var(--elevated)]" />
            <span className="flex w-full max-w-[380px] flex-col gap-[16px]">
              {[82, 66, 74, 58].map((w) => <span key={w} className={`${BAR} block h-[11px]`} style={{ width: `${w}%` }} />)}
            </span>
          </div>
        </DeckBox>
        <span className="mt-[10px] flex items-center px-[2px] md:mt-[14px]"><BandTitle title={tuningHubCopy.toolsHead} count={String(TILES.length)} /></span>
        <div className="grid grid-cols-1 gap-[8px] md:grid-cols-2 md:gap-[10px]">
          {TILES.map((size, i) => (
            <div key={i} className={`anim-skeleton flex ${size} flex-col gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] px-[16px] py-[14px]`}>
              <span className={`${BAR} block h-[13px] w-[130px]`} />
              <span className={`${BAR} block h-[10px] w-[72%]`} />
              <span className={`${BAR} mt-auto block h-[10px] w-[96px]`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
