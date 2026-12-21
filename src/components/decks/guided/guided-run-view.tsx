"use client";

// The guided build's run window (handoff R1 to R5): Upgrade's chrome (a sheet on a phone, a 720 dialog from md), the picks tracker, then
// the wait, the failed run or the result. It is the engine's view only: the picks steps are PR D's. The window reads the run through
// `useGuidedRun`; closing it leaves the run going (the deck holds it, and its page says so).
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { useDialogA11y } from "../../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../../lib/a11y/inert-page";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { dollars } from "../../../lib/copy/credits-page";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { GuidedState } from "../../../lib/guided/store";
import type { StrategyKey } from "../../../lib/strategy/score";
import { CreditsText } from "../../ui/credits-text";
import { waiting } from "../../ui/pending-mark";
import { SteadyLabel } from "../../ui/steady-label";
import { useSheetDrag } from "../../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../../ui/sheet-grabber";
import { useAiSweepRef } from "../../ui/use-ai-sweep";
import { useVisualViewportFrame, VV_FRAME } from "../../ui/visual-viewport";
import { PendingReporter } from "../../shell/pending-reporter";
import { StrategyIcon } from "../strategy-icon";
import { BracketMark } from "../bracket-mark";
import { GamePlan } from "../synopsis-stages";
import type { FindingArt } from "../receipt-modal";
import type { BuiltPart, RunPlan } from "../../../lib/guided/ready";
import type { CheckedSynopsis } from "../../../lib/synopsis/types";
import { useClock } from "../precons/upgrade/wait-view";
import type { GuidedRun } from "./use-guided-run";
import { directionShown } from "../../../lib/guided/sheet";

/** D8: the run's words as drawn back, or null when it was given none. */
const wordsOf = (run: GuidedState) => (run.direction ? directionShown(run.direction) || null : null);

/** D8: Help me choose's *You wrote*: the mono label, then the words quoted whole (clamped where room is short). */
function YouWrote({ text, clamp, className = "" }: { text: string; clamp?: 1 | 2 | 3; className?: string }) {
  const lc = clamp === 1 ? "line-clamp-1" : clamp === 2 ? "line-clamp-2" : clamp === 3 ? "line-clamp-3" : "";
  return (
    <div data-testid="guided-you-wrote" className={`flex min-w-0 flex-col gap-[3px] ${className}`}>
      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{copy.wrote}</span>
      <p className={`m-0 ${lc} text-[13.5px] leading-[1.5] text-[color:var(--fg)] [overflow-wrap:anywhere] [text-wrap:pretty]`}>{`\u201c${text}\u201d`}</p>
    </div>
  );
}

const copy = guidedBuildCopy.run;
// The foot's presses are Upgrade's: the accent fill, dimmed and still when off, and the hairline ghost.
export const ACCENT_PRESS = "inline-flex h-[46px] cursor-pointer items-center justify-center rounded-[8px] border-0 bg-[color:var(--accent)] px-[16px] font-sans text-[13px] font-semibold text-[color:var(--bg)] no-underline transition-colors hover:bg-[color:var(--accent-hover)] disabled:cursor-default disabled:bg-[color:var(--elevated)] disabled:text-[color:var(--fg-faint)] disabled:hover:bg-[color:var(--elevated)] md:h-[40px]";
export const GHOST_PRESS = "inline-flex h-[46px] cursor-pointer items-center justify-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[16px] font-sans text-[13px] font-semibold text-[color:var(--fg)] no-underline disabled:cursor-default disabled:opacity-50 md:h-[40px]";
export const FOOT = "flex flex-none flex-col gap-[8px] md:flex-row md:items-center md:justify-between md:gap-[16px]";
export const FOOT_LINE = "m-0 font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)] md:order-1 md:min-w-0 md:flex-1";

/** The pick's words, for the picks line and the tracker's cells. */
export function runPicks(run: GuidedState) {
  return {
    strategy: run.strategyLabel,
    bracket: run.bracketTarget as 2 | 3 | 4,
    pool: copy.pool[run.poolMode],
  };
}

function PicksLine({ run }: { run: GuidedState }) {
  const p = runPicks(run);
  const parts = [p.strategy, copy.bracket(p.bracket), p.pool];
  const words = wordsOf(run);
  return (
    <div className="flex flex-col gap-[10px]">
      <p className="m-0 font-mono text-[11px] text-[color:var(--fg-faint)]">
        {parts.map((part, i) => <span key={part}>{i > 0 ? " · " : ""}<b className="font-semibold text-[color:var(--fg-body)]">{part}</b></span>)}
      </p>
      {words && <YouWrote text={words} clamp={2} />}
    </div>
  );
}

/** The tracker under the title while a run is out: every step done, the player's pick inside each cell. Not pressable: the picks of a run that has started do not change. */
function RunTracker({ run }: { run: GuidedState }) {
  const p = runPicks(run);
  const cells = [
    { key: "strategy", label: copy.steps.strategy, pick: p.strategy },
    { key: "bracket", label: copy.steps.bracket, pick: `${p.bracket} · ${BRACKET_NAMES[p.bracket]}` },
    { key: "cards", label: copy.steps.cards, pick: p.pool },
  ];
  return (
    <ol className="m-0 flex flex-none list-none gap-[4px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[4px]" aria-label={copy.steps.label}>
      {cells.map((c) => (
        <li key={c.key} className="flex min-w-0 flex-1">
          <span className="flex min-h-[44px] min-w-0 flex-1 items-center gap-[8px] rounded-[7px] border border-solid border-transparent px-[10px] py-[6px] text-left text-[color:var(--fg-faint)] md:min-h-[40px]">
            <span aria-hidden className="flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[color:var(--accent)] font-mono text-[10px] text-[color:var(--bg)]">✓</span>
            <span className="flex min-w-0 flex-col">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.08em]">{c.label}</span>
              <span className="block min-w-0 truncate text-[12px] text-[color:var(--fg)]">{c.pick}</span>
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

type RowState = "done" | "now" | "next";
function Row({ state, children }: { state: RowState; children: ReactNode }) {
  return (
    <li className="flex items-center gap-[10px] text-[13px]" aria-current={state === "now" ? "step" : undefined}>
      <span aria-hidden className={"flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full font-mono text-[10px] "
        + (state === "done" ? "bg-[color:var(--accent)] text-[color:var(--bg)]" : state === "now" ? "border border-solid border-[color:var(--accent)]" : "border border-solid border-[color:var(--border-strong)]")}>
        {state === "done" ? "✓" : state === "now" ? <span className="h-[6px] w-[6px] rounded-full bg-[color:var(--accent)]" /> : null}
      </span>
      <span className={state === "next" ? "text-[color:var(--fg-faint)]" : "text-[color:var(--fg-body)]"}>{children}</span>
      <span className="sr-only">{copy.stateSr[state]}</span>
    </li>
  );
}

/** R1: the sharpening is out. */
function WaitView({ run }: { run: GuidedState }) {
  const clock = useClock(run.createdAt.getTime());
  const sweepRef = useAiSweepRef();
  const s = run.strategyLabel;
  return (
    <div className="flex flex-col gap-[12px]" aria-busy="true">
      <PicksLine run={run} />
      {/* One live region for the whole wait: the clock ticks inside it, so it is `off` and the phase is announced by the rows' own text. */}
      <div ref={sweepRef} role="status" className="ai-sweep flex flex-col gap-[8px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[12px_14px]">
        <p className="m-0 flex flex-wrap items-baseline gap-x-[10px] text-[13px] text-[color:var(--fg-body)]">
          <span aria-hidden className="font-mono text-[13px] font-semibold text-[color:var(--fg)]">{clock}</span>
          <span>{copy.wait.building(s)}</span>
          <span className="font-mono text-[12px] text-[color:var(--fg-muted)]">{copy.wait.usual}</span>
        </p>
        <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{copy.wait.leave}</p>
        <span aria-hidden className="mt-[4px] block h-[2px] rounded-full bg-[color:var(--accent)]" style={{ width: "40%" }} />
      </div>
      <ol className="m-0 flex list-none flex-col gap-[10px] p-0 pl-[2px]">
        <Row state="done">{copy.wait.filled}</Row>
        <Row state="now">{copy.wait.sharpening(s)}</Row>
      </ol>
    </div>
  );
}

function FailedView({ run, deckName }: { run: GuidedState; deckName: string }) {
  return (
    <div className="flex flex-col gap-[10px]">
      <PicksLine run={run} />
      <p role="alert" className="m-0 font-mono text-[11.5px] leading-[1.55]" style={{ color: "var(--danger)" }}>{copy.failed.line}</p>
      <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{copy.failed.kept(deckName)}</p>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-[3px] rounded-[7px] px-[12px] py-[8px]">
      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{label}</span>
      <span className="flex items-baseline gap-[6px] text-[14px] font-semibold text-[color:var(--fg)]">{children}</span>
    </div>
  );
}
const SUB = "font-mono text-[12px] font-normal text-[color:var(--fg-body)]";

const KICK = "font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";
/** The bar's ink per source, quiet to loud: what the build added for the strategy is the accent. Open slots are a dashed gap. */
const PART_INK: Record<BuiltPart["kind"], string> = { foundation: "var(--border-strong)", best: "var(--fg-faint)", guided: "var(--accent)", open: "transparent" };

/** Where the ready deck's cards came from (the create's passes and the run; cards added by hand are not drawn): one bar split by source, then a row per source with its swatch, figure and line. */
function Built({ parts, strategy }: { parts: BuiltPart[]; strategy: string }) {
  const b = copy.result.built;
  // The cards the bar accounts for; open slots are drawn, never counted as cards.
  const total = parts.reduce((n, p) => (p.kind === "open" ? n : n + p.n), 0);
  const head = (p: BuiltPart) => p.kind === "foundation" ? b.foundation(p.n) : p.kind === "best" ? b.best(p.n) : p.kind === "guided" ? b.guided(p.n, strategy) : p.n === 1 ? b.openOne : b.open(p.n);
  const line = (p: BuiltPart) => (p.kind === "foundation" ? b.foundationLine : p.kind === "best" ? b.bestLine : p.kind === "guided" ? b.guidedLine : b.openLine) + (p.buy > 0 ? b.buy(p.buy) : "");
  return (
    <section className="flex flex-col gap-[10px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px] md:p-[16px]">
      <div className="flex items-baseline justify-between gap-[12px]">
        <h3 className={`m-0 font-normal ${KICK}`}>{b.label}</h3>
        <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{b.total(total)}</span>
      </div>
      <div aria-hidden className="flex h-[10px] w-full gap-[2px] overflow-hidden rounded-full">
        {parts.map((p) => (
          <span key={p.kind} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flex: `${p.n} 1 0`, background: PART_INK[p.kind], ...(p.kind === "open" ? { outline: "1px dashed var(--border-strong)", outlineOffset: "-1px" } : {}) }} />
        ))}
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-[10px] p-0 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:gap-[14px]">
        {parts.map((p) => (
          <li key={p.kind} className="grid grid-cols-[10px_minmax(0,1fr)] items-start gap-x-[10px] gap-y-[2px]">
            <span aria-hidden className="mt-[5px] h-[10px] w-[10px] rounded-[3px]" style={{ background: PART_INK[p.kind], ...(p.kind === "open" ? { outline: "1px dashed var(--border-strong)", outlineOffset: "-1px" } : {}) }} />
            <span className="text-[13.5px] font-semibold leading-[1.35] text-[color:var(--fg)]">{head(p)}</span>
            <span className="col-start-2 font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-muted)]">{line(p)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How the deck plays (Hugh 2026-12-20: the deck's name, not the strategy's): the Overview's own Game plan (three stages, each led by its card), drawn from the run's plan. */
function Plays({ plan, deckName, strategyKey }: { plan: RunPlan; deckName: string; strategyKey: string }) {
  const art: FindingArt = new Map(Object.values(plan.cards).map((c) => [c.oracleId, { name: c.name, imageUri: c.imageUri }]));
  const content = { primer: { strategy: plan.stages }, cards: plan.cards, alternate: null, backup: null } as unknown as CheckedSynopsis;
  const text = (t: string) => t.replace(/\[\[([^\[\]]+)\]\]/g, "$1");
  return (
    <section className="flex flex-col gap-[12px]">
      <div className="flex items-center gap-[10px]">
        <span className="flex h-[32px] w-[32px] flex-none items-center justify-center rounded-full bg-[color:var(--elevated)] text-[color:var(--accent-text)]"><StrategyIcon strategy={strategyKey as StrategyKey} size={18} /></span>
        <span className="flex min-w-0 flex-col gap-[2px]">
          <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{copy.result.plays(deckName)}</h3>
          <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{copy.result.playsLine}</span>
        </span>
      </div>
      <GamePlan content={content} art={art} text={text} basedOn={() => null} alternateBasedOn={null} />
    </section>
  );
}

/** Guided v2's Ready read (proposal): the themes kept, what code held the draft to, and the draft's cards by role with their reasons. */
export type V2Ready = {
  commanderName: string;
  themes: { key: string; label: string }[];
  weighed: {
    mechanics: string[];
    lands: { count: number; avg: string; reveals: number; basics: number };
    gc: string[];
    gcMax: number;
    combos: boolean;
    spares: number;
    winCons: string[];
    words: string[];
    critic: number;
  };
  roles: { role: string; cards: { name: string; reason: string; kept?: boolean; buy?: boolean }[] }[];
};

const CHECK = "mt-[1px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--accent)_22%,var(--surface))] font-mono text-[10px] text-[color:var(--accent-text)]";

/** What the build held itself to: each row a check code ran on the draft, a head and one line. Never a model's say-so. */
function Weighed({ v, run }: { v: V2Ready; run: GuidedState }) {
  const w = copy.result.weighed;
  const p = runPicks(run);
  const w2 = v.weighed;
  const money = run.poolMode === "owned" ? w.moneyOwned : run.poolMode === "budget" && run.budgetCents ? w.moneyBudget(dollars(run.buyTotalCents ?? 0), dollars(run.budgetCents)) : w.money(dollars(run.buyTotalCents ?? 0));
  const rows: [string, string, ReactNode?][] = [
    [w.read(v.commanderName), w.readLine(w2.mechanics)],
    [w.lands(w2.lands.count), w.landsLine(w2.lands.avg, w2.lands.reveals)],
    [w.bracket(p.bracket, BRACKET_NAMES[p.bracket]), w.bracketLine(w2.gc, w2.gcMax, w2.combos), <BracketMark key="b" bracket={p.bracket} px={22} />],
    [money, w.moneyLine(w2.spares)],
    [w.winCons, w.winConsLine(w2.winCons)],
    ...(w2.words.length > 0 ? [[w.words, w.wordsLine(w2.words)] as [string, string]] : []),
    ...(w2.critic > 0 ? [[w.critic(w2.critic), w.criticLine] as [string, string]] : []),
  ];
  return (
    <section className="flex flex-col gap-[12px] rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[14px] md:p-[16px]">
      <h3 className={`m-0 font-normal ${KICK}`}>{w.label}</h3>
      <ul className="m-0 grid list-none grid-cols-1 gap-[12px] p-0 md:grid-cols-2 md:gap-x-[20px]">
        {rows.map(([head, line, mark]) => (
          <li key={head} className="flex items-start gap-[10px]">
            {mark ? <span aria-hidden className="-ml-[2px] -mt-[1px] flex w-[22px] flex-none justify-center">{mark}</span> : <span aria-hidden className={CHECK}>✓</span>}
            <span className="flex min-w-0 flex-col gap-[2px]">
              <span className="text-[13.5px] font-semibold leading-[1.35] text-[color:var(--fg)]">{head}</span>
              <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{line}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The 99 by role: a count per role, each opening its cards with the build's one-line reason. One open at a time. */
function Roles({ v, openRole }: { v: V2Ready; openRole?: string }) {
  const r = copy.result.roles;
  const [open, setOpen] = useState<string | null>(openRole ?? null);
  const total = v.roles.reduce((n, g) => n + g.cards.length, 0) + v.weighed.lands.count;
  const tiles = [{ role: "lands", n: v.weighed.lands.count }, ...v.roles.map((g) => ({ role: g.role, n: g.cards.length }))];
  const group = v.roles.find((g) => g.role === open) ?? null;
  return (
    <section className="flex flex-col gap-[10px]">
      <div className="flex flex-col gap-[2px]">
        <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{r.label(total)}</h3>
        <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{r.hint}</span>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-[6px] p-0 md:grid-cols-4">
        {tiles.map((t) => {
          const on = open === t.role;
          return (
            <li key={t.role} className="flex">
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : t.role)}
                className={"flex min-h-[44px] flex-1 cursor-pointer items-center justify-between gap-[8px] rounded-[8px] border border-solid px-[12px] py-[8px] text-left md:min-h-[40px] "
                  + (on ? "border-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_10%,var(--surface))]" : "border-[color:var(--border-strong)] bg-[color:var(--surface)]")}>
                <span className="text-[13px] text-[color:var(--fg)]">{r.names[t.role] ?? t.role}</span>
                <span className="flex items-center gap-[6px] font-mono text-[12px] text-[color:var(--fg-body)]">{t.n}<span aria-hidden className="text-[10px] text-[color:var(--fg-faint)]">{on ? "▴" : "▾"}</span></span>
              </button>
            </li>
          );
        })}
      </ul>
      {open === "lands" && <p className="m-0 rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[12px_14px] text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{r.lands(v.weighed.lands.basics, v.weighed.lands.count - v.weighed.lands.basics)}</p>}
      {group && (
        <ul className="m-0 flex list-none flex-col rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-0">
          {group.cards.map((c) => (
            <li key={c.name} className="flex flex-col gap-[2px] border-0 border-t border-solid border-[color:var(--border)] p-[10px_14px] first:border-t-0">
              <span className="flex flex-wrap items-baseline gap-x-[8px] text-[13.5px] font-semibold text-[color:var(--fg)]">{c.name}
                {c.kept && <span className="font-mono text-[9.5px] font-normal uppercase tracking-[0.08em] text-[color:var(--accent-text)]">{r.kept}</span>}
                {c.buy && <span className="font-mono text-[9.5px] font-normal uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{r.buy}</span>}
              </span>
              <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{c.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ResultView({ run, deckName }: { run: GuidedState; deckName: string }) {
  const p = runPicks(run);
  const short = run.state === "short";
  const buy = run.buyTotalCents ? dollars(run.buyTotalCents) : null;
  const words = wordsOf(run);
  const h = run.heldBuys;
  // Guided polish T2: `built` from the deck's fill passes, `plan` from the run's own reply (no extra call), read beside a finished run.
  const built = run.built ?? null;
  const plan = run.plan ?? null;
  const v2 = (run as GuidedState & { v2?: V2Ready; openRole?: string }).v2 ?? null;
  const openRole = (run as GuidedState & { openRole?: string }).openRole;
  const held = !h || h.decks.length === 0 ? null : h.decks.length === 1 ? copy.result.heldIn(h.count, h.decks[0]) : copy.result.heldAcross(h.count, h.decks.length);
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="grid grid-cols-2 gap-[2px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[3px] md:grid-cols-4">
        {v2 ? (
          <div className="col-span-2 flex min-w-0 flex-col gap-[3px] rounded-[7px] px-[12px] py-[8px]">
            <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{copy.result.themesFact}</span>
            <span className="flex min-w-0 items-baseline gap-[6px] text-[14px] font-semibold text-[color:var(--fg)]">
              <span className="self-center text-[color:var(--accent-text)]"><StrategyIcon strategy={v2.themes[0]!.key as StrategyKey} size={14} /></span>
              <span className="min-w-0 truncate">{v2.themes[0]!.label}{v2.themes.length > 1 && <span className="font-normal text-[color:var(--fg-body)]">{` · ${v2.themes.slice(1).map((t) => t.label).join(" · ")}`}</span>}</span>
            </span>
          </div>
        ) : <Fact label={copy.result.facts.strategy}><span className="text-[color:var(--accent-text)]"><StrategyIcon strategy={run.strategyKey as StrategyKey} size={14} /></span>{run.strategyLabel}</Fact>}
        <Fact label={copy.result.facts.bracket}><span className="self-center"><BracketMark bracket={p.bracket} px={22} /></span>{p.bracket} <span className={SUB}>{BRACKET_NAMES[p.bracket]}</span></Fact>
        {!v2 && <Fact label={copy.result.facts.sharpened}>{run.pairs.length} <span className={SUB}>{copy.result.cards}</span></Fact>}
        <Fact label={copy.result.facts.toBuy}>{buy ? <span className={SUB + " text-[14px] font-semibold text-[color:var(--fg)]"}>{buy}</span> : copy.result.none}</Fact>
        {words && <YouWrote text={words} clamp={3} className="col-span-2 border-0 border-t border-solid border-[color:var(--border)] px-[12px] py-[8px] md:col-span-4" />}
      </div>
      {/* Held copies L3 (H6): the run's buys that another deck holds, named. Under the facts, above the short line. */}
      {held && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{held}</p>}
      {short && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{copy.result.short(run.pairs.length, p.bracket)}</p>}
      {!v2 && built && <Built parts={built} strategy={run.strategyLabel} />}
      {plan && <Plays plan={plan} deckName={deckName} strategyKey={v2 ? v2.themes[0]!.key : run.strategyKey} />}
      {v2 && <Weighed v={v2} run={run} />}
      {v2 && <Roles v={v2} openRole={openRole} />}
    </div>
  );
}

export function GuidedRunDialog({ deckId, deckName, g, onClose }: {
  deckId: string;
  deckName: string;
  /** The run as the caller reads it (`useGuidedRun`): the page's line and this window share one read. */
  g: GuidedRun;
  onClose: () => void;
}) {
  const { run } = g;
  const dialog = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useDialogA11y(dialog, onClose, { initialFocusRef: closeRef });
  const drag = useSheetDrag(true, onClose);
  const inertRef = useInertWhileOpen(true);
  const visible = useVisualViewportFrame();

  // The window's stage: a run out is a wait; a run that finished (kept its charge or short) is the result. No Overview is written for it
  // (Hugh, 2026-11-21), so there is no stage between.
  const stage: "wait" | "failed" | "result" = run.state === "running" ? "wait" : run.state === "failed" ? "failed" : "result";
  const heldLine = stage === "wait";
  const openHref = `/decks/${deckId}`;

  return (
    <div ref={inertRef} className={`fixed inset-0 ${VV_FRAME} z-50 flex flex-col justify-end md:justify-center md:px-[16px]`} style={visible}>
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-[rgba(16,13,10,0.74)]" />
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={drag.style} className="relative z-10 mx-auto flex h-[calc(100dvh-24px)] w-full flex-col gap-[14px] overflow-hidden rounded-[16px_16px_0_0] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-[10px_18px_18px] md:h-auto md:max-h-[88dvh] md:max-w-[720px] md:rounded-[14px] md:p-[24px_24px_20px]">
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} />
        <div className="flex flex-none items-start justify-between gap-[12px]">
          <h2 id={titleId} className="m-0 min-w-0 flex-1 font-display text-[20px] font-normal text-[color:var(--fg)]">{stage === "result" ? copy.result.title(deckName) : copy.title(deckName)}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={copy.close} className="-mr-[10px] -mt-[10px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[15px] text-[color:var(--fg-muted)]">{"✕"}</button>
        </div>
        {stage !== "result" && <RunTracker run={run} />}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="-m-[6px] flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto overflow-x-hidden p-[6px]">
            {stage === "wait" && <WaitView run={run} />}
            {stage === "failed" && <FailedView run={run} deckName={deckName} />}
            {stage === "result" && <ResultView run={run} deckName={deckName} />}
          </div>
        </div>
        {heldLine && (
          <div className={FOOT}>
            <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
              <button type="button" disabled className={`${ACCENT_PRESS} flex-1 md:flex-none`}>{copy.wait.pressing(run.strategyLabel)}</button>
            </div>
            <p className={FOOT_LINE}>{copy.wait.held}</p>
          </div>
        )}
        {stage === "failed" && (
          <div className={FOOT}>
            <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
              <button type="button" onClick={() => !g.starting && g.retry()} {...waiting(g.starting)} className={`${ACCENT_PRESS} flex-[2] md:flex-none`}>
                <SteadyLabel hold={[copy.failed.retry, guidedBuildCopy.sheet.confirm.pressing]}>{g.starting ? guidedBuildCopy.sheet.confirm.pressing : copy.failed.retry}</SteadyLabel>
              </button>
              <Link href={openHref} className={`${GHOST_PRESS} flex-1 md:flex-none`}>{copy.failed.open}<PendingReporter href={openHref} /></Link>
            </div>
            <div className="flex flex-col gap-[4px] md:order-1 md:min-w-0 md:flex-1">
              <p className={FOOT_LINE.replace("md:order-1 ", "")}><CreditsText text={wordsOf(run) ? copy.failed.retryLineWords : copy.failed.retryLine} /></p>
              {g.refused && <p role="alert" className="m-0 font-mono text-[10.5px] leading-[1.5]" style={{ color: "var(--danger)" }}>{copy.failed.retryRefused}</p>}
            </div>
          </div>
        )}
        {stage === "result" && (
          <div className="flex flex-none md:justify-end">
            <Link href={openHref} className={`${ACCENT_PRESS} flex-1 md:flex-none`}>{copy.result.open(deckName)}<PendingReporter href={openHref} /></Link>
          </div>
        )}
      </div>
    </div>
  );
}
