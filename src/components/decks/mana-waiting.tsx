"use client";

// Mana Balance while its first count is out (Hugh, 2026-12-24: "please fix those blank moments"), in the way Suggested changes
// waits (`suggested-waiting.tsx`): the view's own words stand from the first frame, a row for each color of the deck, and
// every figure and control is a shape, breathing, at the size it lands at. The citation is itself, live, since no read
// changes it. An Improve my mana result kept from this visit is known to the door alone, so the door waits closed.

import type { ReactNode } from "react";

import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { manaBalanceCopy as copy } from "../../lib/copy/mana-balance";
import { sampleHandCopy } from "../../lib/copy/sample-hand";
import type { BalanceColor } from "../../lib/tuning/mana-balance";
import { colorName } from "../../lib/tuning/mana-view";
import { LineShape, WordShapes } from "../ui/loading-shapes";
import { BAND_GROUND, BAND_HEIGHT, BAND_RULE, BandTitle, DeckBox, DeckBoxBand, DeckBoxFoot } from "./deck-box";
import { MANA_HEADING, type ManaSectionId } from "./mana-balance-view";
import { ColorDisc, KarstenCitation, MANA_FIGURE, MANA_GRID, MANA_MINI, MANA_SUB } from "./mana-evidence";
import { MANA_DOOR_PANEL } from "./mana-improve-door";
import { hardestClause } from "./mana-sections";

/** Widths for figures not read yet: the length of an ordinary count, its split and a two-line "for {card}". */
const SHARE = copy.table.share(24, 48);
const SPLIT = copy.table.split(16, 4);

function ColorRowShape({ c, i }: { c: BalanceColor; i: number }) {
  const bar = (w: number) => (
    <span className="flex items-center gap-[8px]">
      <span className="h-[14px] flex-none rounded-[3px] bg-[color:var(--border-strong)]" style={{ width: `${w}%` }} />
      <WordShapes className={MANA_FIGURE}>{SHARE}</WordShapes>
    </span>
  );
  return (
    <li className={`${MANA_GRID} items-start border-b border-b-[color:var(--border)] px-[2px] py-[11px]`}>
      <span className="flex items-center gap-[8px]">
        <ColorDisc c={c} size={18} />
        <span className="text-[13px] text-[color:var(--fg)]">{colorName(c)}</span>
      </span>
      <span className="order-last flex min-w-0 flex-col gap-[4px] md:order-none">
        <span className={MANA_MINI}>{copy.table.head.pips}</span>
        <span className="anim-skeleton block">{bar([44, 32, 50, 38, 28][i % 5]!)}</span>
      </span>
      <span className="order-last flex min-w-0 flex-col gap-[4px] md:order-none">
        <span className={MANA_MINI}>{copy.table.head.sources}</span>
        <span className="anim-skeleton block">{bar([40, 36, 44, 32, 30][i % 5]!)}</span>
        <WordShapes className={`anim-skeleton ${MANA_SUB}`}>{SPLIT}</WordShapes>
      </span>
      <span className="flex min-w-0 flex-col items-end gap-[3px] text-right md:items-start md:text-left">
        <span className={MANA_MINI}>{copy.table.head.needed}</span>
        <WordShapes className="anim-skeleton font-mono text-[13px] font-medium">20</WordShapes>
        <span className="anim-skeleton block w-full">
          <LineShape w={130} h={8} line={14.5} className="justify-end md:justify-start" />
          <LineShape w={70} h={8} line={14.5} className="justify-end md:justify-start" />
        </span>
      </span>
    </li>
  );
}

/** A folded section or door's band: its title, its clause as a bar, and the mark at its end. */
function BandShape({ title, clause, open = false, end }: { title: string; clause: string; open?: boolean; end?: ReactNode }) {
  return (
    <DeckBox className="mt-[14px]! md:mt-[18px]!">
      <div className={`flex ${BAND_HEIGHT} items-center justify-between gap-[12px] py-[8px] pl-[14px] pr-[14px] md:pl-[16px] md:pr-[16px] ${BAND_GROUND} ${open ? BAND_RULE : ""}`}>
        <span className="min-w-0">
          <BandTitle title={title} />
          <span className="block font-mono text-[10.5px] font-normal md:ml-[12px] md:inline md:text-[11.5px]"><WordShapes className="anim-skeleton">{clause}</WordShapes></span>
        </span>
        {end ?? <LineShape w={12} line={14} className="anim-skeleton flex-none" />}
      </div>
      {open ? (
        <div className="anim-skeleton flex flex-col gap-[10px] px-[14px] py-[12px] md:px-[16px]">
          {[58, 72, 46, 64, 52, 68].map((w) => <LineShape key={w} w={`${w}%`} line={32} />)}
        </div>
      ) : null}
    </DeckBox>
  );
}

export function ManaWaiting({ colors, commander, isOpen, sampleHand }: {
  /** The colors the table will list, W U B R G. None: the deck has no color to count, and the view is its shorter one. */
  colors: readonly BalanceColor[];
  commander: string;
  /** The sections left open on this deck, whose bodies hold room too. */
  isOpen: (id: ManaSectionId) => boolean;
  /** The Sample hand door is drawn under Lands. */
  sampleHand: boolean;
}) {
  const colorless = colors.length === 0;
  return (
    <section data-tool-waiting="" aria-busy="true" data-mana-state="counting" className="mt-[18px] flex flex-col gap-[6px] md:mt-6">
      <p role="status" className="sr-only">{deckAnalysisCopy.panel.opening}</p>
      <div aria-hidden inert className="flex flex-col gap-[6px]">
        <div className="flex flex-wrap items-baseline gap-x-[10px] gap-y-[3px]">
          <p className={MANA_HEADING} style={{ color: "var(--fg)" }}>{copy.title}</p>
          <WordShapes className="anim-skeleton font-mono text-[10.5px]">{copy.sub(88, 52)}</WordShapes>
        </div>
        {colorless ? (
          <div className="rounded-[10px] border border-[color:var(--border-strong)] bg-[var(--surface)] px-[14px] py-[12px] text-[12.5px] leading-[1.55]">
            <WordShapes className="anim-skeleton">{copy.thin.colorless}</WordShapes>
          </div>
        ) : (
          <p className="max-w-[660px] text-[13px] leading-[1.6] [text-wrap:pretty] text-[color:var(--fg-body)] md:text-[13.5px]">{copy.lead}</p>
        )}
        <DeckBox className="!mt-[14px] md:!mt-[18px]">
          <DeckBoxBand as="p" title={copy.sections.colors.label} count={colorless ? undefined : colors.length} />
          <div className="px-[14px] md:px-[16px]">
            {colorless ? null : (
              <>
                <div className={`hidden border-b border-b-[color:var(--border)] px-[2px] py-[8px] font-mono text-[9.5px] uppercase tracking-[0.12em] text-[color:var(--fg-locked)] md:grid ${MANA_GRID}`}>
                  <span>{copy.table.head.color}</span>
                  <span>{copy.table.head.pips}</span>
                  <span>{copy.table.head.sources}</span>
                  <span>{copy.table.head.needed}</span>
                </div>
                <ul>{colors.map((c, i) => <ColorRowShape key={c} c={c} i={i} />)}</ul>
              </>
            )}
            {/* The colorless line: nearly every deck holds a colorless source. */}
            <div className="anim-skeleton border-b border-b-[color:var(--border)] px-[2px] py-[10px]"><LineShape w={230} line={19.5} /></div>
          </div>
          {colorless ? null : (
            <DeckBoxFoot><span className="flex min-h-[44px] items-center font-mono text-[11px] md:min-h-[32px]"><WordShapes className="anim-skeleton">{copy.needs.toggle}</WordShapes></span></DeckBoxFoot>
          )}
        </DeckBox>
        {colorless ? null : <BandShape title={copy.sections.hardest.label} clause={hardestClause(colors)} open={isOpen("hardest")} />}
        <BandShape title={copy.sections.lands.label} clause={copy.sections.lands.clause(36, 9, "36.0")} open={isOpen("lands")} />
        {sampleHand ? <BandShape title={sampleHandCopy.title} clause={sampleHandCopy.doorClause(80, 36)} end={<LineShape w={92} line={19} className="anim-skeleton flex-none" />} /> : null}
        {colorless ? null : (
          <div className={`mt-[14px] md:mt-[18px] ${MANA_DOOR_PANEL}`}>
            <div className="flex flex-wrap items-center gap-x-[16px] gap-y-[10px]">
              <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-[4px]">
                <p className="text-[13.5px] font-semibold text-[color:var(--fg)]">{copy.door.title}</p>
                <p className="text-[12.5px] leading-[1.5] [text-wrap:pretty]"><WordShapes className="anim-skeleton">{copy.door.lead(commander)}</WordShapes></p>
              </div>
              <span className="anim-skeleton flex h-[44px] flex-[1_1_100%] items-center justify-center rounded-[8px] border border-[color:var(--border-strong)] px-[16px] text-[13px] font-semibold md:h-[32px] md:flex-none">
                <WordShapes>{copy.door.button}</WordShapes>
              </span>
            </div>
          </div>
        )}
      </div>
      <div className={colorless ? "mt-[14px] md:mt-[18px]" : "mt-[8px]"}><KarstenCitation landOnly={colorless} /></div>
    </section>
  );
}
