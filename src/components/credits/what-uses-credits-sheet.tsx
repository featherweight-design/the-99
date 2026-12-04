"use client";

import { creditsCopy } from "../../lib/copy/credits";
import { landingCopy } from "../../lib/copy/landing";
import { ModalChrome } from "../decks/receipt-modal";
import { CreditTips } from "../landing/credit-tips";

const c = landingCopy.credits;

/**
 * 11.12: `What uses credits?` opens this sheet in place, over the surface the reader is on, instead of leaving for the
 * About entry. Its body IS the landing page's `With credits` column (title, per-run chip, sub and the ⓘ rows), so the
 * two lists cannot drift; the free tools follow as one quiet line. `Get more credits` stays on the line that opened it, so the sheet carries no foot.
 * No new copy: every word is `landingCopy.credits` / `creditsCopy`.
 */
export function WhatUsesCreditsSheet({ onClose, suggestedTwo, upgradeUnits }: {
  onClose: () => void;
  /** The same claims the landing reads (`LandingClaims`): Suggested changes' 2-credit rule and Upgrade this precon's row. */
  suggestedTwo: boolean;
  upgradeUnits: number | null;
}) {
  const tools = upgradeUnits ? [...landingCopy.tools, landingCopy.upgradeTool] : landingCopy.tools;
  return (
    <ModalChrome
      title={creditsCopy.link}
      closeLabel={landingCopy.sheet.close}
      onClose={onClose}
      width={520}
      fit
    >
      <div className="flex flex-col gap-[14px] px-[18px] pb-[18px] pt-[16px] text-left">
        <div className="rounded-[14px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))] bg-[color:var(--surface-inset)] p-[16px]">
          <h3 className="m-0 mb-[4px] flex items-center gap-[10px] font-sans text-[16px] font-semibold text-[color:var(--fg)]">
            {c.paid.title}
            <span className="inline-flex h-[22px] items-center gap-[5px] whitespace-nowrap rounded-[6px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_50%,transparent)] px-[8px] font-mono text-[10.5px] font-medium tracking-[0.04em] text-[color:var(--accent-text)]">
              <i aria-hidden="true" className="block h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
              {suggestedTwo || upgradeUnits ? c.paid.chip : c.paid.chipOne}
            </span>
          </h3>
          <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">{c.paid.sub}</p>
          <CreditTips suggestedTwo={suggestedTwo} tools={tools} upgradeUnits={upgradeUnits ?? 0} />
        </div>
        <p className="m-0 px-[2px] text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)]">
          <b className="font-semibold text-[color:var(--fg-body)]">{c.free.title}.</b> {c.free.items.join(" · ")}
        </p>
      </div>
    </ModalChrome>
  );
}
