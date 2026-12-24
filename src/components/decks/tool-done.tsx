"use client";

import type { ReactNode } from "react";

import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import { ARROW_CLASS } from "../ui/chevron";
import { useOpenHistory, useOpenLanding } from "./review-run";

/**
 * 8.6: a tuning tool's Done state (Proposed cuts at the line; Suggested changes after an apply, with Undo as its `action`), the success disc with its check, a figure when the head does not already say it, the tool's own head and line,
 * and the two ways on (every tool, and History, where the run now lives). Each way is drawn only where the hub hands it.
 */
export function ToolDone({ figure, head, body, testId, action }: { /** A figure the head does not already say; Proposed cuts gives none, its head names the line. */ figure?: string; head: ReactNode; body: ReactNode; testId?: string; /** A tool's own press beside the two ways on (Suggested changes' Undo). */ action?: ReactNode }) {
  const openLanding = useOpenLanding();
  const openHistory = useOpenHistory();
  return (
    <div data-testid={testId} className="anim-gentle-in mt-[14px] flex flex-col gap-[14px] rounded-[12px] px-[16px] py-[16px] md:flex-row md:items-center md:gap-[20px] md:px-[20px] md:py-[18px]"
      style={{ background: "color-mix(in oklab, var(--success) 7%, var(--surface))", border: "1px solid color-mix(in oklab, var(--success) 55%, var(--border))" }}>
      <span className="flex items-center gap-[12px] md:flex-none">
        <span aria-hidden className="flex h-[40px] w-[40px] flex-none items-center justify-center rounded-full" style={{ background: "color-mix(in oklab, var(--success) 18%, transparent)", border: "1px solid var(--success)" }}>
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="var(--success)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>
        </span>
        {figure ? <span className="font-display text-[30px] font-bold leading-none md:text-[34px]" style={{ color: "var(--fg)" }}>{figure}</span> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
        {head ? <span data-done="head" className="text-[14px] font-semibold" style={{ color: "var(--fg)" }}>{head}</span> : null}
        <span data-done="body" className="text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-body)" }}>{body}</span>
      </span>
      {openLanding || openHistory || action ? (
        <span className="flex flex-wrap gap-[8px] md:flex-none md:flex-nowrap">
          {action}
          {openHistory ? (
            <button type="button" onClick={openHistory} className="inline-flex h-[44px] flex-1 cursor-pointer items-center justify-center gap-[6px] rounded-[8px] bg-transparent px-[14px] text-[13px] font-medium text-[color:var(--fg-body)] [border:1px_solid_var(--border-strong)] md:h-[34px] md:flex-none">
              {tuningHubCopy.tools.history.name}<span aria-hidden className={ARROW_CLASS}>→</span>
            </button>
          ) : null}
          {openLanding ? (
            // Three presses do not fit one phone row: with an `action` the filled one takes its own, above the other two.
            <button type="button" onClick={openLanding} className={`inline-flex h-[44px] ${action ? "order-first basis-full md:order-none md:basis-auto" : "flex-1"} cursor-pointer items-center justify-center gap-[6px] rounded-[8px] border-0 bg-[color:var(--fg)] px-[14px] text-[13px] font-semibold text-[color:var(--bg)] md:h-[34px] md:flex-none`}>
              {tuningHubCopy.allTools}<span aria-hidden className={ARROW_CLASS}>→</span>
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
