"use client";
// /rules (rules R1): keyword definitions, and every bracket and ban change (moved here from /about/rules). The promise
// leads: No AI where Magic already has the answers. The tab is the address (`?tab=changes`), so a change can be linked to.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { rulesCopy } from "../../lib/copy/rules";
import { mirrorUrl } from "../../lib/url/mirror";
import { ArrowLabel } from "../ui/chevron";
import { Keywords } from "./keywords-box";
import { PendingReporter } from "../shell/pending-reporter";
import { SegmentedSwitch } from "../ui/segmented-switch";

const copy = rulesCopy.page;
export type RulesTab = "keywords" | "changes";

export function RulesPage({ changes, start = "keywords" }: { changes: ReactNode; start?: RulesTab }) {
  const [tab, setTab] = useState<RulesTab>(start);
  const show = (next: RulesTab) => {
    setTab(next);
    mirrorUrl(next === "changes" ? "/rules?tab=changes" : "/rules");
  };
  return (
    <div className="flex flex-col pb-[32px] md:px-[30px]">
      <div className="w-full max-w-[920px]">
        <header className="flex flex-col gap-[6px] px-[16px] pt-[18px] md:px-0 md:pt-[30px]">
          <h1 className="m-0 font-display text-[27px] font-semibold text-[color:var(--fg)] md:text-[34px] md:tracking-[0.01em]">{copy.title}</h1>
          <p className="m-0 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:balance]">{copy.line}</p>
        </header>
        <div className="flex flex-col gap-[16px] px-[16px] pt-[16px] md:px-0 md:pt-[20px]">
          <aside data-rules-promise className="flex items-start gap-[12px] rounded-[12px] border border-solid p-[14px] md:px-[18px] md:py-[16px]"
            style={{ borderColor: "color-mix(in srgb, var(--accent) 40%, transparent)", background: "color-mix(in srgb, var(--accent) 8%, transparent)" }}>
            <span aria-hidden className="mt-[7px] h-[9px] w-[9px] flex-none rotate-45 bg-[color:var(--accent)]" />
            <div className="min-w-0">
              <p className="m-0 font-display text-[17px] font-semibold leading-[1.3] text-[color:var(--fg)] [text-wrap:balance] md:text-[19px]">{copy.promise.lead}</p>
              <p className="m-0 mt-[5px] text-[14px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:pretty]">{copy.promise.text}</p>
              <Link href="/ai" className="-mb-[10px] mt-[2px] inline-flex min-h-[44px] items-center text-[13.5px] font-semibold text-[color:var(--accent-text)] no-underline hover:underline md:mb-0 md:mt-[8px] md:min-h-0"><ArrowLabel>{copy.promise.press}</ArrowLabel><PendingReporter href="/ai" /></Link>
            </div>
          </aside>
          <div className="md:self-start"><SegmentedSwitch kind="tabs" ariaLabel={copy.tabsAria} fill value={tab} onChange={show}
            segments={[{ value: "keywords", label: copy.tabs.keywords }, { value: "changes", label: copy.tabs.changes }]} /></div>
          {tab === "keywords" ? <Keywords /> : changes}
          {tab === "keywords" ? <p className="m-0 text-[13.5px] text-[color:var(--fg-muted)]">{copy.rulings}</p> : null}
        </div>
      </div>
    </div>
  );
}
