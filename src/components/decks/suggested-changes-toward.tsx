"use client";

// The strategy a Suggested changes run is aimed at. Its own file: the intake it stands over is drawn on public pages too, and a strategy's
// cards bring the deck page's links with them (`check:public-reads`).
import type { Toward, TowardCard } from "../../lib/commander-strategies/toward";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { StrategyFaces } from "../commanders/strategy-ideas";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { LINK } from "./suggested-changes-intake";

const aim = strategyIdeasCopy.toward;

/** The strategy a run is aimed at, in the focus line's place: how far the deck is, and every card it is missing, the ones the limits leave out too. */
export function TowardLine({ toward, missing, onChange }: { toward: Toward; missing: readonly TowardCard[]; onChange: () => void }) {
  const of = toward.cards.length;
  return (
    <div role="group" aria-label={aim.label} data-sc-toward-line="" className="mb-[16px] flex flex-col gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] p-[14px]">
      <div className="flex flex-col gap-[6px]">
        <div className="flex items-baseline justify-between gap-[10px]">
          <span className="font-mono text-[10px] font-medium uppercase leading-[1.35] tracking-[0.14em] text-[color:var(--fg-faint)]">{aim.label}</span>
          <button type="button" onClick={onChange} className={`${TOUCH_HIT_INLINE} font-mono text-[11.5px] ${LINK}`}>{aim.change}</button>
        </div>
        <span className="text-[15px] font-semibold leading-[1.35] text-[color:var(--fg)]">{toward.name}</span>
      </div>
      <p className="text-[13px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty]">{aim.has(of - missing.length, of)}</p>
      <StrategyFaces cards={missing} />
    </div>
  );
}
