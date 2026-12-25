"use client";
// The one credits modal (credits modal addendum D9, README C1-C12): `Where credits work`, opened from every credit line,
// Home's welcome strip and the /credits Welcome cell. It replaces the two sheets that used to answer this (`WhereCreditsWork`
// and `WhatUsesCreditsSheet`). Order: the status line, the `With credits` card (the landing's ⓘ rows, each with its where
// line as the Try it link), the `Free, always` group, then `Get more credits` while buying is on and the reader is not
// already on /credits. The rows and their links follow this reader's cards and decks (`CreditUses.sheet`).

import Link from "next/link";
import { useCallback, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

import type { WelcomeWhereFrom } from "../../lib/analytics/tool-events";
import { creditsCopy } from "../../lib/copy/credits";
import { landingCopy } from "../../lib/copy/landing";
import { sheetDay, welcomeCreditsCopy, type LeadLine } from "../../lib/copy/welcome-credits";
import type { SheetRow, WelcomeFacts } from "../../lib/payments/welcome-sheet";
import { ModalChrome } from "../decks/receipt-modal";
import { CreditTips } from "../landing/credit-tips";
import { PendingReporter } from "../shell/pending-reporter";
import { AiLabel } from "../ui/ai-label";
import { GetMoreLink } from "../ui/get-more-link";
import { useHydrated } from "../ui/hydrated-art";
import { Lock } from "../ui/lock";
import { useCreditUsesLoader, type CreditUses } from "./credit-uses-context";

const c = landingCopy.credits;
const s = welcomeCreditsCopy.sheet;

/**
 * A lot's date in the reader's own day (G4), as the /credits Free cell draws its reset time: after hydration. Until then
 * `ready` is false and `text` is the UTC day, which the server and the hydrating render agree on, drawn `invisible` by
 * the caller so the line keeps its room and never shows a day that is not the reader's.
 */
export function useLocalDay(ms: number, format: (at: Date, timeZone?: string) => string): { text: string; ready: boolean } {
  const hydrated = useHydrated();
  return hydrated ? { text: format(new Date(ms)), ready: true } : { text: format(new Date(ms), "UTC"), ready: false };
}

/** The grant line's words for the lot's state. A used-up lot reads as the standing line instead (the modal never calls this for one). */
export function grantLine(facts: WelcomeFacts, day: string): LeadLine {
  if (facts.lot === "expiring") return s.expiring(facts.left, facts.days, day, facts.free, facts.weekly);
  if (facts.lot === "held") return s.held(facts.left, day, facts.free, facts.weekly);
  return s.partly(facts.left, facts.units, day, facts.free, facts.weekly);
}

/** The sheet's row ids, as the landing's tools name them (`CreditTips` reads `landingCopy.tools`). */
const TOOL_OF_ROW: Record<SheetRow["id"], string> = {
  overview: "overview",
  suggested: "suggested",
  "look-deeper": "deeper",
  "help-me-choose": "choose",
  "find-a-deck-read": "which",
  upgrade: "upgrade",
  guided: "guided",
};

const TRY =
  "relative inline-flex min-h-[24px] items-center font-mono text-[11px] text-[color:var(--accent-text)] underline decoration-[color:var(--accent-dim)] underline-offset-[3px] " +
  "after:absolute after:-inset-x-[4px] after:-inset-y-[10px] after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]";

/** A row's where line (C4): the Try it link when the row has a landing, a plain faint line when it has none. */
function WhereLine({ id, name, where, href }: { id: string; name: string; where: string; href: string | null }) {
  if (!href) return <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{where}</span>;
  return (
    <Link href={href} data-credits-try={id} aria-label={s.tryLink(name, where)} className={TRY}>
      {where}
      <PendingReporter href={href} />
    </Link>
  );
}

/** The lock line (no collection yet) or the needs-a-deck line, drawn once over the rows it speaks for. */
function RuleLine({ kind, text }: { kind: "lock" | "reason"; text: string }) {
  return (
    <p data-credits-line={kind} className="m-0 flex items-center gap-[8px] font-mono text-[11px] text-[color:var(--fg-muted)]">
      {kind === "lock" ? (
        <Lock size="md" ink="var(--fg-locked)" className="flex-none" />
      ) : (
        <i aria-hidden className="block h-[6px] w-[6px] flex-none rotate-45 border border-[color:var(--fg-faint)]" />
      )}
      {text}
    </p>
  );
}

/** C8: the status line at the top. A live welcome lot says what is left and when it goes; with no credit left it is the standing line; otherwise nothing. */
function Status({ uses }: { uses: CreditUses }) {
  const lot = uses.lot && uses.lot.lot !== "usedUp" ? uses.lot : null;
  const day = useLocalDay(lot?.expiresAtMs ?? 0, sheetDay);
  const hydrated = useHydrated();
  if (lot) {
    const grant = grantLine(lot, day.text);
    const warn = lot.lot === "expiring";
    return (
      <p
        data-credits-status={lot.lot}
        className={`m-0 text-[13px] leading-[1.5] [text-wrap:pretty] ${warn ? "text-[color:var(--warning)]" : "text-[color:var(--fg-body)]"} ${day.ready ? "" : "invisible"}`}
      >
        {grant.before}
        <b className={`font-semibold ${warn ? "text-[color:var(--warning)]" : "text-[color:var(--fg)]"}`}>{grant.lead}</b>
        {grant.rest}
      </p>
    );
  }
  if (uses.standing) {
    const { total, nextAtMs, weekly } = uses.standing;
    const next = nextAtMs === null ? null : new Date(nextAtMs);
    return (
      <p data-credits-status="spent" className={`m-0 font-mono text-[12px] leading-[1.5] text-[color:var(--fg-muted)] ${hydrated ? "" : "invisible"}`}>
        {weekly && next ? creditsCopy.weekly.noneLeft(next) : creditsCopy.standing(0, total, next)}
      </p>
    );
  }
  return null;
}

export function CreditsModal({ uses, onClose, returnFocusRef, onCreditsPage = false }: {
  uses: CreditUses;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** On /credits the reader is already there: no `Get more credits` foot (C9). */
  onCreditsPage?: boolean;
}) {
  const sheet = uses.sheet;
  const upgradeUnits = uses.upgradeUnits ?? 0;
  const byId = new Map<string, SheetRow>();
  for (const r of [...(sheet?.lead ?? []), ...(sheet?.rows ?? [])]) byId.set(TOOL_OF_ROW[r.id], r);
  // The sheet decides which rows this reader sees and in what order; with none (every row off) the landing's own list stands.
  // The Guided build rides Upgrade's switch (About refresh R2, G7), so it is listed with it, last.
  const all = uses.upgradeUnits ? [...landingCopy.tools, landingCopy.upgradeTool, landingCopy.guidedTool] : landingCopy.tools;
  const tools = sheet ? [...sheet.lead, ...sheet.rows].flatMap((r) => all.filter((t) => t.id === TOOL_OF_ROW[r.id])) : all;
  // The line sits over the first row it speaks for, taken from the rows drawn (a row the landing list drops cannot host it).
  const firstRow = sheet?.shape === "locked" ? tools[0] : tools.find((t) => sheet?.rows.some((r) => TOOL_OF_ROW[r.id] === t.id));
  const lineBefore = sheet?.line ? firstRow?.id : undefined;
  return (
    <ModalChrome title={s.title} closeLabel={s.close} onClose={onClose} width={520} fit unstacked returnFocusRef={returnFocusRef}>
      <div data-credits-modal={sheet?.shape ?? "plain"} className="flex flex-col gap-[14px] px-[18px] pb-[18px] pt-[16px] text-left">
        <Status uses={uses} />
        <div className="rounded-[14px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))] bg-[color:var(--surface-inset)] p-[16px]">
          <div className="mb-[4px] flex items-center gap-[10px]">
            <h3 className="m-0 font-sans text-[16px] font-semibold text-[color:var(--fg)]">{c.paid.title}</h3>
            <AiLabel tools />
            <span className="inline-flex h-[22px] items-center gap-[5px] whitespace-nowrap rounded-[6px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_50%,transparent)] px-[8px] font-mono text-[10.5px] font-medium tracking-[0.04em] text-[color:var(--accent-text)]">
              <i aria-hidden="true" className="block h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
              {uses.upgradeUnits ? c.paid.chipGuided : uses.suggestedTwo ? c.paid.chip : c.paid.chipOne}
            </span>
          </div>
          <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">{c.paid.sub}</p>
          <CreditTips
            suggestedTwo={uses.suggestedTwo}
            tools={tools}
            upgradeUnits={upgradeUnits}
            whereFor={sheet ? (toolId) => {
              const r = byId.get(toolId);
              return r ? <WhereLine id={r.id} name={r.name} where={r.where} href={r.tryHref} /> : null;
            } : undefined}
            divider={sheet?.line && lineBefore ? { beforeId: lineBefore, node: <RuleLine kind={sheet.line.kind} text={sheet.line.text} /> } : undefined}
          />
        </div>
        <div data-credits-free>
          <h3 className="m-0 flex flex-wrap items-baseline gap-x-[10px] font-sans text-[14px] font-semibold text-[color:var(--fg)]">
            {c.free.title}
            <span className="text-[12.5px] font-normal text-[color:var(--fg-muted)]">{c.free.sub}</span>
          </h3>
          {sheet && sheet.free.length > 0 ? (
            <ul role="list" className="m-0 mt-[6px] flex list-none flex-col p-0">
              {sheet.free.map((r) => (
                <li key={r.id} className="flex flex-col gap-[2px] border-t border-solid border-t-[color:var(--border)] py-[9px] text-[14px] leading-[1.45] text-[color:var(--fg-body)] first:border-t-0">
                  <span>{r.name}</span>
                  <WhereLine id={r.id} name={r.name} where={r.where} href={r.tryHref} />
                </li>
              ))}
            </ul>
          ) : null}
          <p className="m-0 mt-[8px] text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)]">{c.free.items.join(" · ")}</p>
        </div>
        {uses.payments && !onCreditsPage ? <div data-credits-more><GetMoreLink className="mt-0" /></div> : null}
      </div>
    </ModalChrome>
  );
}

/**
 * The press and the modal it opens, shared by every opener (D9, C10): Home's strip, the /credits cell and each `What uses
 * credits?` phrase. The load is `CreditUsesContext`'s, read on the press, and it counts the press from `from`. A press whose load is running ignores a second
 * one; one that rejects says so (`usesFailed`) instead of doing nothing. `available` is false with no loader (the landing,
 * a signed-out page), where the phrase stays plain text.
 */
export function useCreditsModal(from: WelcomeWhereFrom, opts: { onCreditsPage?: boolean; returnFocusRef?: RefObject<HTMLElement | null> } = {}): {
  press: () => void;
  pending: boolean;
  available: boolean;
  status: ReactNode;
  modal: ReactNode;
} {
  const load = useCreditUsesLoader();
  const [uses, setUses] = useState<CreditUses | null>(null);
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const { onCreditsPage, returnFocusRef } = opts;
  const press = useCallback(() => {
    if (!load || state === "pending") return;
    setState("pending");
    load(from).then((u) => { setState("idle"); setUses(u); }, () => setState("failed"));
  }, [load, state, from]);
  return {
    press,
    pending: state === "pending",
    available: load !== null,
    status: state === "failed" ? <span role="status" data-testid="credit-uses-failed"> {creditsCopy.usesFailed}</span> : null,
    // Portaled: an opener sits in a <p> or a pressable row, and a sheet of blocks belongs to neither (its presses stop here too).
    modal: uses
      ? createPortal(
          <div onClick={(e) => e.stopPropagation()}>
            <CreditsModal uses={uses} onClose={() => setUses(null)} returnFocusRef={returnFocusRef} onCreditsPage={onCreditsPage} />
          </div>,
          document.body,
        )
      : null,
  };
}
