"use client";

// Suggested changes while its first read is out (Hugh, 2026-12-23: "there's a brief delay where nothing shows"). The form's
// own words stand from the first frame, and its controls are shapes, breathing, at the size they land at: the visit's draft,
// the chips and the bracket choices are known before the read, so they hold their real sizes. What already works before the
// read (the focus line, the drift line, the way back to History) is itself, live. A run already going, or finished on this
// visit, is known only once the read answers, so it shows the form's shape until then.

import type { ReactNode } from "react";

import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import { plainText } from "../../lib/decks/notes-body";
import type { BracketCard, NoticedChip } from "../../lib/tuning/v2/intake";
import { LineShape } from "../ui/loading-shapes";
import { ChipWords, CountWords, Step } from "./suggested-changes-intake";

const copy = suggestedChangesV2Copy.intake;
const limits = deckDescriptionCopy.limits;
const EDGE = "border border-solid border-[color:var(--border-strong)]";
const LABEL = "font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";

/** The panel's own frame and title, so neither moves when the form lands. What stands `above` and `below`
 *  the title is live. */
function Frame({ above, below, children }: { above?: ReactNode; below?: ReactNode; children: ReactNode }) {
  return (
    <section
      data-tool-waiting=""
      aria-busy="true"
      className="rounded-[11px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[14px] py-[16px] md:rounded-[12px] md:px-[20px] md:py-[18px]"
    >
      <p role="status" className="sr-only">{deckAnalysisCopy.panel.opening}</p>
      {above}
      <p aria-hidden className="font-display text-[17px] font-semibold text-[color:var(--fg)] md:text-[19px]">{deckTuningCopy.panel.heading}</p>
      {below ? <div className="mt-[14px] md:mt-[16px]">{below}</div> : null}
      {children}
    </section>
  );
}

/** A run History reopened: its lines, as rows. */
export function RunWaiting({ meta }: { meta: ReactNode }) {
  return (
    <Frame above={meta}>
      <div aria-hidden inert className="anim-skeleton mt-[16px] flex flex-col gap-[10px]">
        {[62, 78, 54, 70, 60].map((w) => (
          <span key={w} className="flex h-[64px] flex-col justify-center gap-[6px] rounded-[10px] border border-solid border-[color:var(--border)] px-[14px]">
            <LineShape w={`${w / 2}%`} h={11} line={16} />
            <LineShape w={`${w}%`} h={8} line={14} />
          </span>
        ))}
      </div>
    </Frame>
  );
}

export function IntakeWaiting({ focusLine, count, request, chips, bracket, bracketIndex, owned, drift, reads }: {
  focusLine: ReactNode;
  count: number;
  /** The visit's own words so far, which the box grows to hold. */
  request: string;
  chips: readonly NoticedChip[];
  bracket: BracketCard | null;
  bracketIndex: number;
  /** Only cards I own is on, so step 3 offers the other decks under it. */
  owned: boolean;
  /** The deck is off 99: the drift line, over the foot. */
  drift: ReactNode;
  /** The foot's `It also reads…` line will draw. */
  reads: boolean;
}) {
  return (
    <Frame below={focusLine}>
      <div aria-hidden inert className={focusLine ? "" : "mt-[14px] md:mt-[16px]"}>
        <div className="flex flex-col gap-[16px] md:gap-[18px]">
          <p className="text-[12.5px] leading-[1.6] text-[color:var(--fg-body)] md:text-[13.5px]">{copy.lead}</p>
          <ol className="flex flex-col gap-[18px] md:gap-[20px]">
            <Step n={1} title={copy.count.title} sub={copy.count.sub}>
              <div className="anim-skeleton flex flex-col gap-[10px] md:flex-row md:items-center md:gap-[14px]">
                <span className={`${EDGE} flex h-[46px] w-[134px] items-center justify-center rounded-[9px] md:h-[42px] md:w-[126px]`}>
                  <LineShape w={12} h={14} line={20} />
                </span>
                <Words className="text-[12.5px] leading-[1.5] md:text-[13px]">
                  <CountWords count={count} />
                </Words>
              </div>
            </Step>
            <Step n={2} title={copy.request.title}>
              <div className="flex flex-col gap-[14px] md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,330px)] md:gap-x-[12px] md:gap-y-[14px] md:[grid-template-areas:'box_bracket'_'chips_chips']">
                <div className={`${EDGE} anim-skeleton flex min-h-[122px] flex-col justify-between rounded-[10px] bg-[color:var(--surface)] p-[12px] md:[grid-area:box]`}>
                  {request.trim() ? (
                    <Words className="whitespace-pre-wrap break-words text-[16px] leading-[1.5] [@media(pointer:fine)]:md:text-[13.5px]">{plainText(request)}</Words>
                  ) : <LineShape w={220} line={20} />}
                  <span className="flex justify-between"><LineShape w={112} line={24} /><LineShape w={48} line={24} /></span>
                </div>
                {chips.length > 0 ? (
                  <div className="flex flex-col gap-[8px] md:[grid-area:chips]">
                    <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.noticed.head}</p>
                    <p className="text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.noticed.help}</p>
                    <ul className="anim-skeleton flex flex-wrap gap-[6px]">
                      {chips.map((chip) => (
                        <li key={chip.id} className={`${EDGE} flex min-h-[44px] items-center rounded-[9px] py-[6px] pr-[26px] pl-[10px] text-[12.5px] leading-[1.35] md:min-h-[40px]`}>
                          <Words><ChipWords chip={chip} inBox={false} /></Words>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {bracket ? (
                  <div className={`flex flex-col gap-[9px] rounded-[10px] ${EDGE} bg-[color:var(--surface-rail)] p-[12px] md:[grid-area:bracket]`}>
                    <p className="flex items-baseline gap-[8px]">
                      <span className="text-[13px] font-semibold text-[color:var(--fg)]">{copy.bracket.head}</span>
                      <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{bracket.now}</span>
                    </p>
                    <div className="anim-skeleton grid grid-cols-2 gap-[6px]">
                      {bracket.options.map((o, i) => (
                        <span key={`${o.choice}:${o.target}`} className={`flex min-h-[44px] items-center rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] py-[4px] pr-[10px] pl-[33px] text-[12.5px] leading-[1.3] ${i === bracketIndex ? "font-semibold" : ""}`}>
                          <Words>{o.label}</Words>
                        </span>
                      ))}
                    </div>
                    <Words className="anim-skeleton text-[12px] leading-[1.5]">{bracket.options[bracketIndex]?.note}</Words>
                  </div>
                ) : null}
              </div>
            </Step>
            <Step n={3} title={copy.restrictions.title} sub={copy.restrictions.sub}>
              <div className="flex flex-col gap-[14px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px] lg:grid lg:max-w-[820px] lg:grid-cols-[200px_200px_minmax(0,320px)] lg:items-end lg:gap-[16px]">
                <p className={`${LABEL} lg:col-span-full`}>{limits.heading}</p>
                {[limits.capLabel, limits.setLabel, limits.ownLabel].map((label, i) => (
                  <div key={label} className="flex flex-col gap-[6px]">
                    <span className={LABEL}>{label}</span>
                    <span className="anim-skeleton flex gap-[6px]">
                      {(i === 2 ? [72, 96] : [64]).map((w) => (
                        <span key={w} className={`${EDGE} flex h-[40px] flex-1 items-center rounded-[8px] px-[12px] ${i === 2 ? "justify-center" : ""}`}><LineShape w={w} line={20} /></span>
                      ))}
                    </span>
                  </div>
                ))}
                {owned ? (
                  <div className="anim-skeleton flex min-h-[44px] items-start gap-[10px] px-[2px] pt-[4px] lg:col-span-full lg:min-h-0 lg:items-center lg:border-t lg:border-solid lg:border-[color:var(--border)] lg:pt-[12px]">
                    <span className={`${EDGE} mt-[1px] h-[18px] w-[18px] flex-none rounded-[4px]`} />
                    <span className="flex flex-col gap-[3px] lg:flex-row lg:items-baseline lg:gap-[10px]">
                      <Words className="text-[13px] font-medium">{limits.otherDecks}</Words>
                      <Words className="text-[12px] leading-[1.45]">{limits.otherDecksLine}</Words>
                    </span>
                  </div>
                ) : null}
              </div>
            </Step>
          </ol>
        </div>
      </div>
      {drift}
      <div aria-hidden inert className="anim-skeleton mt-[16px] flex flex-col gap-[9px] border-0 border-t border-solid border-[color:var(--border)] pt-[15px] md:mt-[18px] md:min-h-[56px] md:flex-row md:items-center md:gap-[16px] md:pt-[16px]">
        <span className={`${EDGE} flex h-[44px] items-center justify-center rounded-[8px] md:h-[43px] md:w-[151px]`}><LineShape w={104} h={12} line={20} /></span>
        <LineShape w={260} line={15} className="justify-center" />
      </div>
      {reads ? <div aria-hidden inert className="anim-skeleton mt-[16px] border-0 border-t border-solid border-[color:var(--border)] pt-[12px] md:mt-[18px]"><LineShape w="70%" h={9} line={17} /></div> : null}
    </Frame>
  );
}

/** A bar over the middle of each line, the weight of `LineShape`'s. */
const BARS = "linear-gradient(transparent 20%, var(--border-strong) 20% 80%, transparent 80%)";

/** Words not usable yet, as bars: the text holds its own width and wrap, and each line is drawn as a bar in its place. */
function Words({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <span className={className}>
      <span className="box-decoration-clone text-transparent [&_*]:!border-transparent [&_*]:!text-transparent" style={{ backgroundImage: BARS }}>{children}</span>
    </span>
  );
}
