"use client";
// /rules (rules R1): keyword definitions, how the stack works (while `STACK_GUIDE_ENABLED` is on for the reader), and every bracket and ban change (moved here from /about/rules). The tab is
// the address (`?tab=changes`), so a change can be linked to. No AI banner here (Hugh, 2026-12-29): the AI policy page says it.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { rulesCopy } from "../../lib/copy/rules";
import { mirrorUrl } from "../../lib/url/mirror";
import { Keywords } from "./keywords-box";
import { InfoLinkTip } from "../ui/ai-label";
import { PendingReporter } from "../shell/pending-reporter";
import { ArrowLabel } from "../ui/chevron";
import { StackIcon } from "../tracker/icons";
import { StackExampleBox } from "../tracker/stack-guide";
import { HowStackWorks } from "./how-stack-works";
import { SegmentedSwitch } from "../ui/segmented-switch";

const copy = rulesCopy.page;
export type RulesTab = "keywords" | "stack" | "changes";
const HEAD = "m-0 font-display text-[21px] font-semibold text-[color:var(--fg)]";

export function RulesPage({ changes, start = "keywords", stack = false }: { changes: ReactNode; start?: RulesTab; stack?: boolean }) {
  const [tab, setTab] = useState<RulesTab>(start);
  const show = (next: RulesTab) => {
    setTab(next);
    mirrorUrl(next === "keywords" ? "/rules" : `/rules?tab=${next}`);
  };
  return (
    <div className="flex flex-col pb-[32px] md:px-[30px]">
      <div className="w-full max-w-[920px]">
        <header className="flex flex-col gap-[6px] px-[16px] pt-[18px] md:px-0 md:pt-[30px]">
          <div className="flex items-center gap-[10px]">
            <h1 className="m-0 font-display text-[27px] font-semibold text-[color:var(--fg)] md:text-[34px] md:tracking-[0.01em]">{copy.title}</h1>
            <InfoLinkTip name={copy.ai.aria} href="/ai" link={copy.ai.link} words={<><strong className="mb-[4px] block font-semibold text-[color:var(--fg)]">{copy.ai.lead}</strong>{copy.ai.text}</>} />
          </div>
          <p className="m-0 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:balance]">{stack ? copy.lineStack : copy.line}</p>
        </header>
        <div className="flex flex-col gap-[16px] px-[16px] pt-[16px] md:px-0 md:pt-[20px]">
          <div className="md:self-start"><SegmentedSwitch kind="tabs" ariaLabel={copy.tabsAria} fill value={tab} onChange={show}
            segments={[{ value: "keywords", label: copy.tabs.keywords }, ...(stack ? [{ value: "stack" as const, label: copy.tabs.stack }] : []), { value: "changes", label: copy.tabs.changes }]} /></div>
          {tab === "keywords" ? <Keywords /> : tab === "stack" ? <Stack /> : changes}
          {tab === "keywords" ? <p className="m-0 text-[13.5px] text-[color:var(--fg-muted)]">{copy.rulings}</p> : null}
        </div>
      </div>
    </div>
  );
}

/** The example leads (Hugh looked for it here first), then the pictures, then the way to the guide itself, which needs a game. */
function Stack() {
  return (
    <>
      <section className="flex flex-col gap-[10px]">
        <div>
          <h2 className={HEAD}>{copy.stack.example}</h2>
          <p className="m-0 mt-[3px] text-[14px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{copy.stack.line}</p>
        </div>
        <StackExampleBox />
      </section>
      <section className="mt-[8px] flex flex-col gap-[10px]">
        <h2 className={HEAD}>{copy.stack.how}</h2>
        <HowStackWorks />
      </section>
      <Link href="/play" className="flex items-center gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface)] px-[14px] py-[12px] no-underline md:px-[18px]">
        <span aria-hidden className="grid size-[40px] flex-none place-items-center rounded-full bg-[color:var(--elevated)] text-[color:var(--accent-text)]"><StackIcon size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-[color:var(--fg)]">{copy.guide.lead}</span>
          <span className="mt-[1px] block text-[13.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{copy.guide.text}</span>
        </span>
        <span className="flex-none whitespace-nowrap text-[13.5px] font-semibold text-[color:var(--accent-text)]"><ArrowLabel>{copy.guide.press}</ArrowLabel></span>
        <PendingReporter href="/play" />
      </Link>
    </>
  );
}
