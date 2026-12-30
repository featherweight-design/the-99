"use client";
// /rules (rules R1): keyword definitions, and every bracket and ban change (moved here from /about/rules). The tab is
// the address (`?tab=changes`), so a change can be linked to. No AI banner here (Hugh, 2026-12-29): the AI policy page says it.
import { useState, type ReactNode } from "react";
import { rulesCopy } from "../../lib/copy/rules";
import { mirrorUrl } from "../../lib/url/mirror";
import { Keywords } from "./keywords-box";
import { InfoLinkTip } from "../ui/ai-label";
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
          <div className="flex items-center gap-[10px]">
            <h1 className="m-0 font-display text-[27px] font-semibold text-[color:var(--fg)] md:text-[34px] md:tracking-[0.01em]">{copy.title}</h1>
            <InfoLinkTip name={copy.ai.aria} href="/ai" link={copy.ai.link} words={<><strong className="mb-[4px] block font-semibold text-[color:var(--fg)]">{copy.ai.lead}</strong>{copy.ai.text}</>} />
          </div>
          <p className="m-0 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:balance]">{copy.line}</p>
        </header>
        <div className="flex flex-col gap-[16px] px-[16px] pt-[16px] md:px-0 md:pt-[20px]">
          <div className="md:self-start"><SegmentedSwitch kind="tabs" ariaLabel={copy.tabsAria} fill value={tab} onChange={show}
            segments={[{ value: "keywords", label: copy.tabs.keywords }, { value: "changes", label: copy.tabs.changes }]} /></div>
          {tab === "keywords" ? <Keywords /> : changes}
          {tab === "keywords" ? <p className="m-0 text-[13.5px] text-[color:var(--fg-muted)]">{copy.rulings}</p> : null}
        </div>
      </div>
    </div>
  );
}
