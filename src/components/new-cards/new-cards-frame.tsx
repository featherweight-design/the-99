"use client";
// Decks for your new cards: the page around its boxes (the head, the range picker, the result line) and the shapes it draws
// while the match is read. One frame for the page and for the route's loading screen, so nothing moves when the cards land.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { newCardsCopy as copy, newCardsRangeCopy } from "../../lib/copy/new-cards";
import { parseRange, RANGE_PARAM, RANGES, type Range } from "../../lib/new-cards/range";
import { FLOW_HEAD, FLOW_HEAD_TITLE, FLOW_TITLE } from "../collection/review-parts";
import { Bar, ProgressEdge } from "../collection/upload-reading";
import { DeckBox } from "../decks/deck-box";
import { PendingReporter } from "../shell/pending-reporter";
import { FilterPanel } from "../ui/filter-panel";

const BACK = "/collection";
const OPTIONS = RANGES.map((r) => ({ code: r, label: copy.range[r], count: 0, disabled: false }));

/** A box's rows in two columns from `md`, for the one box that leads the page. */
export const WIDE_ROWS =
  "md:grid md:grid-cols-2 md:[&>li:nth-child(2)]:[border-top:0] md:[&>li:nth-child(odd)]:[border-right:1px_solid_var(--border)]";

export function NewCardsFrame({ range, loading, result, onRange, children }: {
  range: Range;
  loading: boolean;
  /** `25 of 63 cards stand out for a deck`, once there is something to count. */
  result?: string | null;
  onRange?: (range: Range) => void;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-1 flex-col" aria-busy={loading || undefined}>
      <div className={`${FLOW_HEAD} pl-[6px]!`}>
        <Link href={BACK} aria-label={copy.backAria} className="flex h-[44px] w-[44px] flex-none items-center justify-center text-[22px] text-[color:var(--accent-text)]">
          <span aria-hidden>‹</span>
          <PendingReporter href={BACK} />
        </Link>
        <h1 className={`-ml-[8px] ${FLOW_HEAD_TITLE}`}>{copy.title}</h1>
      </div>
      <div className="hidden md:block md:p-[28px_34px_0]">
        <Link href={BACK} className="font-mono text-[11px] tracking-[0.06em] text-[color:var(--fg-faint)]">
          {copy.back}
          <PendingReporter href={BACK} />
        </Link>
        <h1 className={`mt-[8px]! ${FLOW_TITLE}`}>{copy.title}</h1>
      </div>
      <div className="relative flex min-h-[60px] flex-wrap items-center gap-x-[14px] gap-y-[2px] px-[14px] py-[10px] md:px-[34px] md:py-[14px]">
        {loading ? (
          <div className="absolute inset-x-0 top-0 h-[2px] md:inset-x-[34px]" role="status" aria-label={copy.matching}><ProgressEdge /></div>
        ) : null}
        <FilterPanel
          portalSheet
          desktopRowMinPx={44}
          copy={newCardsRangeCopy}
          options={OPTIONS}
          selected={[range]}
          selectionMode="single"
          selectionOrnament={false}
          showCounts={false}
          searchable={false}
          widthPx={260}
          footerStatus={false}
          onToggle={(code) => onRange?.(code as Range)}
          onClear={() => {}}
        />
        {loading ? (
          <span aria-hidden className="flex h-[17px] items-center max-md:w-full"><Bar w={240} h={10} /></span>
        ) : result ? (
          <p role="status" className="m-0 font-mono text-[11.5px] text-[color:var(--fg-muted)]">{result}</p>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-[14px] px-[14px] pb-[32px] md:gap-[18px] md:px-[34px] md:pb-[48px]">{children}</div>
    </section>
  );
}

function SkeletonBox({ rows, wide = false }: { rows: number; wide?: boolean }) {
  return (
    <DeckBox className="mt-0! md:mt-0!" aria-hidden>
      <div className="flex min-h-[56px] items-center justify-between bg-[color:var(--surface-rail)] px-[14px] [border-bottom:1px_solid_var(--border)] md:min-h-[52px] md:px-[16px]">
        <Bar w={150} h={14} />
        <Bar w={70} />
      </div>
      <ul className={`m-0 list-none p-0 ${wide ? WIDE_ROWS : ""}`}>
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex flex-col gap-[6px] px-[14px] py-[10px] [border-top:1px_solid_var(--border)] first:[border-top:0] md:px-[16px]">
            <div className="flex items-center gap-[10px]">
              <Bar w={40} h={56} />
              <span className="flex-1"><Bar w={i % 2 ? 110 : 134} /></span>
              <span className="md:hidden"><Bar w={44} h={44} /></span>
              <span className="hidden md:block"><Bar w={32} h={32} /></span>
              <span className="md:hidden"><Bar w={64} h={44} /></span>
              <span className="hidden md:block"><Bar w={50} h={32} /></span>
            </div>
            <span className="flex h-[17px] items-center"><Bar w={i % 2 ? 190 : 230} h={9} /></span>
          </li>
        ))}
      </ul>
    </DeckBox>
  );
}

export function NewCardsShapes() {
  return (
    <>
      <SkeletonBox rows={6} wide />
      <div className="flex flex-col gap-[14px] md:grid md:grid-cols-2 md:items-start md:gap-[18px]">
        <SkeletonBox rows={3} />
        <SkeletonBox rows={1} />
      </div>
    </>
  );
}

/** The route's loading screen, on the range the address names. */
export function NewCardsLoading() {
  const range = parseRange(useSearchParams().get(RANGE_PARAM));
  return <NewCardsFrame range={range} loading><NewCardsShapes /></NewCardsFrame>;
}
