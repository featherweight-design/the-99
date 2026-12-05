"use client";
// D9 (credits modal addendum, proposal): ONE modal for `Where they work` (Home strip, /credits Welcome cell) and every
// `What uses credits?` link. The cleaner sheet's frame (ModalChrome 520, the bordered `With credits` card, the ⓘ, one
// cost column) carrying the older sheet's places (the where line and `Try it ›`). Design reference only.

import Link from "next/link";
import type * as React from "react";
import type { RefObject } from "react";
import { creditsCopy } from "../../lib/copy/credits";
import { landingCopy } from "../../lib/copy/landing";
import { sheetDay } from "../../lib/copy/welcome-credits";
import type { WelcomeFacts, WelcomeSheet } from "../../lib/payments/welcome-sheet";
import { ModalChrome } from "../decks/receipt-modal";
import { Icon } from "../landing/icons";
import { GetMoreLink } from "../ui/credits-text";
import { Lock } from "../ui/lock";
import { grantLine, useLocalDay } from "../welcome/where-credits-work";

const c = landingCopy.credits;
type Tool = (typeof landingCopy.tools)[number] | typeof landingCopy.upgradeTool;
/** The modal's row ids against the landing's tool ids: the ⓘ tip is the landing's, so the two lists say the same thing. */
const TIP_OF: Record<string, Tool["id"]> = { overview: "overview", suggested: "suggested", "look-deeper": "deeper", "help-me-choose": "choose", "find-a-deck-read": "which", upgrade: "upgrade" };

export type ModalRow = { id: string; name: string; where: string; cost: string | null; tryHref: string | null };
export type CreditsStatus = { kind: "welcome"; facts: WelcomeFacts } | { kind: "out"; line: string } | null;

function Info({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden
      className={`-my-[10px] ml-[2px] inline-flex h-[44px] w-[44px] items-center justify-center align-middle md:-my-[8px] md:h-[28px] md:w-[28px] ${open ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-faint)]"}`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="8" r="6.3" />
        <path d="M8 7.2v4" strokeLinecap="round" />
        <circle cx="8" cy="4.9" r=".55" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

function Tip({ tool }: { tool: Tool }) {
  return (
    <span className="col-span-full flex flex-col overflow-hidden rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--elevated)] text-left max-md:mb-[3px] max-md:mt-[6px] md:absolute md:left-[-8px] md:top-[calc(100%-30px)] md:z-30 md:w-[330px] md:shadow-[0_14px_34px_rgba(0,0,0,0.5)]">
      <span className="flex gap-[10px] px-[14px] pb-[10px] pt-[12px] text-[13px] leading-[1.55] text-[color:var(--fg-body)]">
        <span aria-hidden="true" className="mt-[1px] flex-none text-[color:var(--accent-text)]"><Icon name={tool.icon} size={18} /></span>
        <span>
          <b className="mb-[3px] block text-[13.5px] font-semibold text-[color:var(--fg)]">{tool.name}</b>
          {tool.tip}
        </span>
      </span>
    </span>
  );
}

export type RowLayout = "stack" | "a" | "b" | "c";

function Row({ row, tipOpen, info, layout = "stack" }: { row: ModalRow; tipOpen: boolean; info: boolean; layout?: RowLayout }) {
  const cut = row.name.lastIndexOf(" ") + 1;
  const tool = [...landingCopy.tools, landingCopy.upgradeTool].find((t) => t.id === TIP_OF[row.id]);
  const COST = "whitespace-nowrap font-mono text-[11.5px] text-[color:var(--accent-text)]";
  const WHERE = "font-mono text-[11px] text-[color:var(--fg-faint)]";
  const name = (
    <span className="col-start-1 row-start-1 self-center text-[14px] font-medium leading-[1.4] text-[color:var(--fg)] [text-wrap:pretty]">
      {row.name.slice(0, cut)}
      <span className="whitespace-nowrap">{row.name.slice(cut)}{info && tool ? <Info open={tipOpen} /> : null}{layout === "c" && row.cost ? <span className={`ml-[4px] ${COST}`}>{row.cost}</span> : null}</span>
    </span>
  );
  const tryIt = (cls: string) => row.tryHref ? (
    <Link href={row.tryHref} className={`inline-flex min-h-[24px] items-center gap-[4px] whitespace-nowrap font-sans text-[12.5px] font-semibold text-[color:var(--accent-text)] ${cls}`}>
      {"Try it"}<span aria-hidden>›</span>
    </Link>
  ) : null;
  let rest: React.ReactNode;
  if (layout === "a") {
    rest = (<>
      <span className={`col-start-1 row-start-2 self-center ${WHERE}`}>{row.where}{row.cost ? <> · <span className="text-[color:var(--accent-text)] text-[11.5px]">{row.cost}</span></> : null}</span>
      {tryIt("col-start-2 row-span-2 row-start-1 self-center justify-self-end")}
    </>);
  } else if (layout === "b") {
    rest = (<>
      {row.cost ? <span className={`col-start-2 row-start-1 self-center justify-self-end ${COST}`}>{row.cost}</span> : null}
      {row.tryHref ? (
        <Link href={row.tryHref} className="col-start-1 row-start-2 inline-flex min-h-[24px] w-fit items-center gap-[5px] self-center font-mono text-[11.5px] text-[color:var(--accent-text)]">
          <span className="underline decoration-[color:var(--accent-dim)] underline-offset-[3px]">{row.where}</span><span aria-hidden>›</span>
        </Link>
      ) : <span className={`col-start-1 row-start-2 self-center ${WHERE}`}>{row.where}</span>}
    </>);
  } else if (layout === "c") {
    rest = (<>
      <span className={`col-start-1 row-start-2 self-center ${WHERE}`}>{row.where}</span>
      {tryIt("col-start-2 row-span-2 row-start-1 self-center justify-self-end")}
    </>);
  } else {
    rest = (<>
      {tryIt("col-start-2 row-start-1 self-center justify-self-end")}
      <span className={`col-start-1 row-start-2 self-center ${WHERE}`}>{row.where}</span>
      {row.cost ? <span className={`col-start-2 row-start-2 self-center justify-self-end ${COST}`}>{row.cost}</span> : null}
    </>);
  }
  return (
    <li data-credits-row={row.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-[12px] gap-y-[1px] border-t border-solid border-t-[color:var(--border)] py-[9px] first:border-t-0">
      {name}
      {rest}
      {tipOpen && tool ? <Tip tool={tool} /> : null}
    </li>
  );
}

function LineMark({ kind, text }: { kind: "lock" | "reason"; text: string }) {
  return (
    <p className="m-0 flex items-center gap-[8px] border-t border-solid border-t-[color:var(--border)] py-[9px] font-mono text-[11px] text-[color:var(--fg-muted)]">
      {kind === "lock" ? <Lock size="md" ink="var(--fg-locked)" className="flex-none" /> : <i aria-hidden className="block h-[6px] w-[6px] flex-none rotate-45 border border-[color:var(--fg-faint)]" />}
      {text}
    </p>
  );
}

function Status({ status }: { status: CreditsStatus }) {
  const welcome = status?.kind === "welcome" ? status.facts : null;
  const day = useLocalDay(welcome?.expiresAtMs ?? 0, sheetDay);
  if (!status) return null;
  if (status.kind === "out") {
    return (
      <p data-credits-status="out" className="m-0 flex items-center gap-[8px] px-[2px] font-mono text-[12px] text-[color:var(--fg-muted)]">
        <i aria-hidden className="block h-[6px] w-[6px] flex-none rotate-45 border border-[color:var(--fg-faint)]" />
        {status.line}
      </p>
    );
  }
  const g = grantLine(status.facts, day.text);
  const warn = status.facts.lot === "expiring";
  return (
    <p data-credits-status={status.facts.lot} className={`m-0 px-[2px] text-[13.5px] leading-[1.55] [text-wrap:pretty] ${warn ? "text-[color:var(--warning)]" : "text-[color:var(--fg-body)]"}`}>
      {g.before}<b className={`font-semibold ${warn ? "text-[color:var(--warning)]" : "text-[color:var(--fg)]"}`}>{g.lead}</b>{g.rest}
    </p>
  );
}

export function CreditsModal({ onClose, sheet, paid, free, suggestedTwo, status, foot, tip = null, layout = "stack" }: {
  layout?: RowLayout;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** The deck-state shape and its line (welcome-sheet's), read for every entry point. */
  sheet: Pick<WelcomeSheet, "shape" | "line">;
  paid: { lead: ModalRow[]; rows: ModalRow[] };
  free: ModalRow[];
  suggestedTwo: boolean;
  status: CreditsStatus;
  /** Payments on, and not opened from /credits. */
  foot: boolean;
  tip?: string | null;
}) {
  return (
    <ModalChrome title="Where credits work" closeLabel="Close" onClose={onClose} width={520} fit>
      <div className="flex flex-col gap-[14px] px-[18px] pb-[18px] pt-[16px] text-left">
        <Status status={status} />
        <div className="rounded-[14px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))] bg-[color:var(--surface-inset)] px-[16px] pb-[6px] pt-[16px]">
          <h3 className="m-0 mb-[4px] flex items-center gap-[10px] font-sans text-[16px] font-semibold text-[color:var(--fg)]">
            {c.paid.title}
            <span className="inline-flex h-[22px] items-center gap-[5px] whitespace-nowrap rounded-[6px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_50%,transparent)] px-[8px] font-mono text-[10.5px] font-medium tracking-[0.04em] text-[color:var(--accent-text)]">
              <i aria-hidden="true" className="block h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
              {suggestedTwo ? c.paid.chip : c.paid.chipOne}
            </span>
          </h3>
          <p className="m-0 mb-[10px] text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">{c.paid.sub}</p>
          {paid.lead.length > 0 ? <ul className="m-0 flex list-none flex-col p-0">{paid.lead.map((r) => <Row key={r.id} row={r} info tipOpen={tip === r.id} layout={layout} />)}</ul> : null}
          {sheet.line ? <LineMark kind={sheet.line.kind} text={sheet.line.text} /> : null}
          <ul className={`m-0 flex list-none flex-col p-0 ${sheet.line ? "[&>li:first-child]:border-t" : ""}`}>{paid.rows.map((r) => <Row key={r.id} row={r} info tipOpen={tip === r.id} layout={layout} />)}</ul>
        </div>
        <section className="px-[17px]">
          <h3 className="m-0 mb-[2px] flex items-baseline gap-[8px] font-sans text-[14px] font-semibold text-[color:var(--fg)]">
            {c.free.title}
            <span className="font-normal text-[12.5px] text-[color:var(--fg-muted)]">{c.free.sub}</span>
          </h3>
          <ul className="m-0 flex list-none flex-col p-0">{free.map((r) => <Row key={r.id} row={r} info={false} tipOpen={false} layout={layout} />)}</ul>
          <p className="m-0 border-t border-solid border-t-[color:var(--border)] pt-[9px] text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)]">{c.free.items.join(" · ")}</p>
        </section>
        {foot ? <div className="-mb-[6px] border-t border-solid border-t-[color:var(--border)] px-[2px] pt-[4px]"><GetMoreLink /></div> : null}
      </div>
    </ModalChrome>
  );
}

export { creditsCopy };
