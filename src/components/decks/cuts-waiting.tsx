"use client";

// Proposed cuts while its first count is out (Hugh, 2026-12-24: "please fix those blank moments"), in the way Suggested changes
// waits (`suggested-waiting.tsx`). How far over the deck is, the page already knows, so the lead and the offer's title are
// themselves; the counted rows, the figures and the press are shapes, breathing, at the size they land at. A run already
// going, or finished on this visit, is known only once the read answers, so it shows the count and the offer until then.

import { deckCutsCopy } from "../../lib/copy/deck-cuts";
import { curveBucket } from "../../lib/decks/stats";
import { isLandFace } from "../../lib/cards/facet";
import type { MixRole } from "../../lib/decks/mix";
import { rareLabel } from "../../lib/tuning/cuts-count";
import { cutsAsk } from "../../lib/tuning/cuts-ask";
import { LineShape, WordShapes } from "../ui/loading-shapes";
import { COUNT_GRID, CutsBand, CutsFrame, overWords } from "./cuts-free-count";

const copy = deckCutsCopy.panel;

/** What the page knows of the count before it is read. */
export type CutsWaitingFacts = {
  /** Cards over the deck's body size. Zero draws the Done box's shape. */
  over: number;
  bodySize: number;
  total: number;
  commander: string;
  /** Rows "What we counted" will hold: those that open a role's cards, and the shorter rest (`expectedCountRows`). */
  rows: { role: number; rest: number };
};

/** How many rows the count will draw, by its own rules (`cutCounts`): a role over its target, the fullest curve slot, the
 *  cards at 7 or more when that is another slot, and the EDHREC line. A bracket row, and a commander with no
 *  average curve or no EDHREC list, need the server's reading and are not guessed. */
export function expectedCountRows(
  cards: readonly { typeLine: string; cmc?: number; quantity: number }[],
  roles: readonly { role: MixRole; have: number; target: number }[],
): CutsWaitingFacts["rows"] {
  const slots = new Map<number, number>();
  for (const c of cards) {
    if (isLandFace(c.typeLine)) continue;
    const slot = curveBucket(c.cmc ?? 0);
    slots.set(slot, (slots.get(slot) ?? 0) + c.quantity);
  }
  const top = slots.get(7) ?? 0;
  const topIsFullest = top > 0 && [...slots].every(([slot, n]) => slot === 7 || n < top);
  // Lands open no list, so their row is a plain one.
  const over = roles.filter((r) => r.have > r.target);
  const lands = over.filter((r) => r.role === "land").length;
  return { role: over.length - lands, rest: lands + 1 + (slots.size > 0 ? 1 : 0) + (top > 0 && !topIsFullest ? 1 : 0) };
}

const BOX = "mt-[14px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] py-[14px]";

export function CutsWaiting({ over, bodySize, total, commander, rows, review }: CutsWaitingFacts & {
  /** A past run History reopened: its named cuts come where the offer would. */
  review: boolean;
}) {
  const asked = cutsAsk(over);
  return (
    <CutsFrame aria-label={copy.heading} data-tool-waiting="" aria-busy="true" className="mt-[18px] md:mt-6">
      <p role="status" className="sr-only">{copy.counting}</p>
      <div aria-hidden inert>
        <p className="font-display text-[17px] font-semibold md:text-[19px]" style={{ color: "var(--fg)" }}>{copy.heading}</p>
        {over === 0 ? (
          <div className="anim-skeleton mt-[12px] flex items-center gap-[14px] rounded-[10px] border border-solid border-[color:var(--border)] px-[14px] py-[14px] md:px-[16px]">
            <span className="block size-[40px] flex-none rounded-full bg-[color:var(--border-strong)]" />
            <span className="flex min-w-0 flex-1 flex-col gap-[4px]"><LineShape w={170} line={21} /><LineShape w="70%" line={19} /></span>
          </div>
        ) : (
          <>
            <p className="mt-[8px] text-[13px] leading-[1.5]" style={{ color: "var(--fg-body)" }}>
              {review ? <WordShapes className="anim-skeleton">{copy.overLead(overWords(over), bodySize)} {copy.lead}</WordShapes> : (
                <><b className="font-semibold" style={{ color: "var(--fg)" }}>{copy.overLead(overWords(over), bodySize)}</b>{" "}{copy.lead}</>
              )}
            </p>
            <div className={`${BOX} px-[14px] md:px-[16px]`}>
              <div className="flex flex-col gap-[3px] md:flex-row md:items-baseline md:gap-[10px]">
                <p className="flex items-center gap-[8px] text-[13.5px] font-semibold" style={{ color: "var(--fg)" }}>
                  {copy.facts.head}
                  <span className="inline-flex h-[20px] items-center rounded-[5px] px-[7px] font-mono text-[10px] font-medium" style={{ color: "var(--fg-muted)", border: "1px solid var(--border-strong)" }}>{copy.chip}</span>
                </p>
                <WordShapes className="anim-skeleton font-mono text-[10.5px]">{copy.facts.read(total, commander, 10000, 3)}</WordShapes>
              </div>
              <ul className="mt-[8px]" style={{ borderTop: "1px solid var(--border)" }}>
                {Array.from({ length: rows.role + rows.rest }, (_, i) => (
                  <li key={i} className={`${COUNT_GRID} items-center py-[9px] ${i < rows.role ? "min-h-[45px] pl-[6px] pr-[4px]" : ""}`} style={{ borderBottom: "1px solid var(--border)" }}>
                    <LineShape w={[30, 34, 32][i % 3]} h={8} line={14} className="anim-skeleton" />
                    <span className="anim-skeleton block min-w-0">
                      {/* The last row, EDHREC's, is a sentence with the commander's name, which can wrap on a phone. */}
                      {i === rows.role + rows.rest - 1
                        ? <WordShapes className="block text-[13px]">{rareLabel(commander)}</WordShapes>
                        : <LineShape w={[96, 72, 118, 84][i % 4]} h={11} line={19.5} />}
                      <LineShape w={112} h={8} line={16.5} className="md:hidden" />
                    </span>
                    <LineShape w={16} h={11} line={19.5} className="anim-skeleton" />
                    <LineShape w={[104, 92, 120][i % 3]} h={8} line={16.5} className="anim-skeleton max-md:hidden" />
                    <span />
                  </li>
                ))}
              </ul>
              <p className="mt-[10px] font-mono text-[10.5px] leading-[1.5]"><WordShapes className="anim-skeleton">{copy.neverCut(commander, 0, 6)}</WordShapes></p>
            </div>
            {review ? (
              <div className={`${BOX} px-[12px] md:px-[14px]`}>
                <LineShape w={110} h={12} line={21} className="anim-skeleton" />
                <ul className="mt-[10px] flex flex-col gap-[8px]">
                  {[52, 44, 60, 48].map((w) => (
                    <li key={w} className="flex h-[72px] flex-col justify-center gap-[4px] rounded-[9px] border border-solid border-[color:var(--border)] px-[12px]">
                      <LineShape w={`${w / 2}%`} h={11} line={20} className="anim-skeleton" />
                      <LineShape w={`${w + 20}%`} h={8} line={18} className="anim-skeleton" />
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <CutsBand>
                <div className="flex flex-col gap-[12px] md:flex-row md:items-start md:justify-between md:gap-[20px]">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>{copy.deeper.offerTitle(asked)}</p>
                    <p className="mt-[5px] text-[12.5px] leading-[1.5]"><WordShapes className="anim-skeleton">{copy.deeper.offerLead(asked)}</WordShapes></p>
                  </div>
                  <span className="anim-skeleton flex h-[44px] w-full flex-none items-center justify-center rounded-[8px] border border-solid border-[color:var(--border-strong)] md:h-[38px] md:w-[216px]">
                    <LineShape w={120} h={12} line={20} />
                  </span>
                </div>
                <LineShape w={170} h={8} line={16} className="anim-skeleton mt-[10px]" />
              </CutsBand>
            )}
          </>
        )}
      </div>
    </CutsFrame>
  );
}
