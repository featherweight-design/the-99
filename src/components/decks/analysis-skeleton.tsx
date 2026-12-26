"use client";

// The Analysis tab while its reading is on the way (loading-states R1): the loaded tab's own boxes, at their loaded
// sizes, with real band titles and shapes for bodies, breathing (`anim-skeleton`, the deck page's own loading pattern).
// The ring, the tab's one loading picture (Hugh, 2026-10-11), sits in the bracket box, where the bracket lands.
// Used two ways: the opening loader (a stored reading is fetched: `Loading…`) and a first Analyze (the press's own
// heading steps, reading then writing). Nothing in it is read but the status line.

import { DeckBox, DeckBoxBand } from "./deck-box";
import { AnalysisRing } from "./analysis-ring";
import { BAR } from "../ui/tile-skeleton";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { deckBenchmarksCopy } from "../../lib/copy/deck-benchmarks";

const copy = deckAnalysisCopy.panel;
const SUNK = "rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)]";
const W = [92, 78, 64];

/**
 * Each box's height as the loaded tab draws it (handoff A2; measured, phone then desktop): the skeleton and the reading
 * swap at one height, so nothing below moves. Whole class strings, since Tailwind reads them as written. A loaded deck
 * with many findings grows inside the findings box only; the skeleton stays at the usual size.
 */
export const SKELETON_HEIGHT = {
  overview: "h-[136px] md:h-[118px]",
  bracket: "h-[358px] md:h-[375px]",
  climb: "h-[209px] md:h-[205px]",
  findings: "h-[277px] md:h-[165px]",
  benchmarks: "h-[678px] md:h-[316px]",
} as const;

function Lines({ n, h = 11, gap = 9 }: { n: number; h?: number; gap?: number }) {
  return (
    <span className="flex flex-col" style={{ gap }}>
      {Array.from({ length: n }, (_, i) => <span key={i} className={`${BAR} block`} style={{ height: h, width: `${W[i % W.length]}%` }} />)}
    </span>
  );
}

/** The Overview box's body while it is written or read. */
export function OverviewShapes() {
  return (
    <div className={`anim-skeleton flex ${SKELETON_HEIGHT.overview} flex-col justify-between px-[16px] pb-[14px] pt-[16px]`}>
      <Lines n={3} h={12} gap={11} />
      <span className={`${BAR} block h-[9px] w-[132px] bg-[color:var(--surface-raised)]`} />
    </div>
  );
}

export function AnalysisSkeleton({ overview, status, body, opening }: {
  /** The opening of a stored reading: `wait` holds the boxes under the 150ms delay with no ring or line, `loader` draws both. */
  opening?: "wait" | "loader";
  /** An overview will paint with the reading: the left column leads with its box, as the loaded tab does. */
  overview: boolean;
  /** The status line under the ring: `Loading…`, or the press's heading. */
  status: string;
  /** The press's second line (reading, writing); none for the opening. */
  body?: string | null;
}) {
  return (
    <div data-testid="analysis-skeleton" data-opening-loader={opening ? (opening === "loader" ? "drawn" : "waiting") : undefined} className="flex flex-col gap-[22px] [overflow-anchor:none] md:gap-[28px]">
      <div className={`flex flex-col gap-[22px] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-start ${overview ? "md:grid-rows-[auto_1fr] md:gap-x-[30px] md:gap-y-[26px]" : "md:gap-[30px]"}`}>
        {overview ? (
          <DeckBox aria-hidden className="md:!mt-0 md:col-start-1 md:row-start-1">
            <DeckBoxBand as="span" title={copy.overview} />
            <OverviewShapes />
          </DeckBox>
        ) : null}
        {/* The bracket box: the verdict's own card, the ring where its marks and name will be, and the one live line. */}
        <div className={`min-w-0 md:col-start-2 md:row-start-1 ${overview ? "md:row-span-2" : ""}`}>
          <div className={`flex ${SKELETON_HEIGHT.bracket} min-w-0 flex-col items-center justify-center gap-[14px] rounded-[11px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] px-[15px] md:rounded-xl md:px-[20px]`}>
            {opening === "wait" ? null : <AnalysisRing busy testId={opening ? "opening-ring" : "skeleton-ring"} />}
            <span role="status" className="flex flex-col items-center gap-[6px] text-center">
              <span className={body ? "font-display text-[17px] text-[color:var(--fg)]" : "font-mono text-[10.5px] tracking-[0.06em] text-[color:var(--fg-faint)] md:text-[11px]"}>{status}</span>
              {body ? <span className="max-w-[260px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{body}</span> : null}
            </span>
          </div>
        </div>
        <DeckBox aria-hidden className={`md:col-start-1 ${overview ? "md:row-start-2" : "md:row-start-1"}`}>
          <DeckBoxBand as="span" title={deckAnalysisCopy.climb.heading} />
          <div className={`anim-skeleton flex ${SKELETON_HEIGHT.climb} flex-col gap-[10px] px-[14px] pt-[14px]`}>
            {[0, 1].map((i) => (
              <span key={i} className={`${SUNK} flex h-[60px] items-center gap-[12px] px-[16px]`}>
                <span className="h-[22px] w-[22px] flex-none rotate-45 rounded-[3px] bg-[color:var(--surface-raised)]" />
                <span className="flex flex-1 flex-col gap-[7px]"><span className={`${BAR} h-[11px] w-[30%]`} /><span className={`${BAR} h-[8px] w-[22%] bg-[color:var(--surface-raised)]`} /></span>
              </span>
            ))}
            <span className={`${BAR} ml-auto mt-[14px] block h-[9px] w-[120px] bg-[color:var(--surface-raised)]`} />
          </div>
        </DeckBox>
      </div>
      <DeckBox aria-hidden>
        <DeckBoxBand as="span" title={deckAnalysisCopy.findings.heading} />
        <div className={`anim-skeleton flex ${SKELETON_HEIGHT.findings} flex-col px-[14px] pt-[6px] md:pt-[14px]`}>
          {/* Phone: the findings' five rows on hairlines. From md: the five tiles. */}
          <ul className="m-0 flex list-none flex-col p-0 md:hidden">
            {Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="flex h-[39px] items-center gap-[10px] border-x-0 border-t-0 border-b-[1px] border-solid border-b-[color:var(--border)]">
                <span className="h-[12px] w-[12px] rounded-[3px] bg-[color:var(--surface-raised)]" /><span className={`${BAR} h-[10px]`} style={{ width: `${[34, 40, 28, 44, 24][i]}%` }} />
              </li>
            ))}
          </ul>
          <div className="hidden grid-cols-5 gap-[10px] md:grid">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className={`${SUNK} flex h-[92px] flex-col justify-center gap-[8px] px-[14px]`}>
                <span className={`${BAR} h-[12px] w-[30px]`} /><span className={`${BAR} h-[10px] w-[70%]`} />
              </span>
            ))}
          </div>
          <span className={`${BAR} mt-[22px] block h-[9px] w-[150px] bg-[color:var(--surface-raised)] md:mt-[26px]`} />
        </div>
      </DeckBox>
      <DeckBox aria-hidden>
        <DeckBoxBand as="span" title={deckBenchmarksCopy.heading} />
        <div className={`anim-skeleton flex ${SKELETON_HEIGHT.benchmarks} flex-col gap-[10px] px-[14px] pt-[6px] md:pt-[14px]`}>
          {/* Phone: three grades on hairlines, then the win speed card. From md: four tiles in a row. */}
          <div className="flex flex-col md:grid md:grid-cols-4 md:gap-[10px]">
            {Array.from({ length: 4 }, (_, i) => (
              <span key={i} className={`flex flex-col gap-[10px] ${i === 3 ? `${SUNK} mt-[14px] h-[92px] border-dashed p-[12px] md:mt-0` : "h-[109px] border-x-0 border-t-0 border-b-[1px] border-solid border-b-[color:var(--border)] py-[12px]"} md:h-[130px] md:rounded-[10px] md:border md:border-solid md:border-[color:var(--border)] md:bg-[color:var(--surface-sunken)] md:p-[14px]`}>
                <span className="flex justify-between"><span className={`${BAR} h-[10px] w-[34%]`} /><span className={`${BAR} h-[14px] w-[22%]`} /></span>
                {i === 3 ? null : <span className="flex gap-[4px]">{Array.from({ length: 5 }, (_, j) => <span key={j} className={`${BAR} h-[5px] flex-1 bg-[color:var(--surface-raised)]`} />)}</span>}
                <span className={`${BAR} h-[9px] w-[62%] bg-[color:var(--surface-raised)]`} />
              </span>
            ))}
          </div>
          <span className={`${SUNK} mt-[18px] block h-[170px] md:mt-0 md:h-[130px]`} />
        </div>
      </DeckBox>
    </div>
  );
}
