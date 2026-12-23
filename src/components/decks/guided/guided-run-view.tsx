"use client";

// The guided build's run window (handoff R1 to R5): Upgrade's chrome (a sheet on a phone, a 720 dialog from md), the picks tracker, then
// the wait, the failed run or the result. It is the engine's view only: the picks steps are PR D's. The window reads the run through
// `useGuidedRun`; closing it leaves the run going (the deck holds it, and its page says so).
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useDialogA11y } from "../../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../../lib/a11y/inert-page";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { dollars } from "../../../lib/copy/credits-page";
import { CARD_CAP_CENTS } from "../../../lib/precons/upgrade/constants";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { GuidedState } from "../../../lib/guided/store";
import type { StrategyKey } from "../../../lib/strategy/score";
import { CreditsText } from "../../ui/credits-text";
import { PendingMark, waiting } from "../../ui/pending-mark";
import { GUIDED_SLOW_MS, GUIDED_STAGES, STAGE_SECONDS, stageRow, type StageFacts } from "../../../lib/guided/stages";
import { SteadyLabel } from "../../ui/steady-label";
import { HELD_WIDE } from "../../ui/held-height";
import { useDiscardedScroll, useWindowTop } from "../../ui/scroll-reset";
import { useSheetDrag } from "../../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../../ui/sheet-grabber";
import { useAiSweepRef } from "../../ui/use-ai-sweep";
import { creep } from "../../../lib/ui/creep";
import { useVisualViewportFrame, VV_FRAME } from "../../ui/visual-viewport";
import { PendingReporter } from "../../shell/pending-reporter";
import { StrategyIcon } from "../strategy-icon";
import { BracketMark } from "../bracket-mark";
import { KeyCards, MissedBracket, Roles, ThemesFact, Weighed, WinConditions } from "./guided-ready-v2";
import { GamePlan } from "../synopsis-stages";
import type { FindingArt } from "../receipt-modal";
import type { BuiltPart, RunPlan } from "../../../lib/guided/ready";
import type { CheckedSynopsis } from "../../../lib/synopsis/types";
import { useClock } from "../precons/upgrade/wait-view";
import type { GuidedRun } from "./use-guided-run";
import { winCards } from "../../../lib/guided/ready-v2";
import { directionShown } from "../../../lib/guided/sheet";

/** D8: the run's words as drawn back, or null when it was given none. */
const wordsOf = (run: GuidedState) => (run.direction ? directionShown(run.direction) || null : null);

/** D8: Help me choose's *You wrote*: the mono label, then the words quoted whole (clamped where room is short). */
function YouWrote({ text, clamp, className = "", label = copy.wrote }: { text: string; label?: string; clamp?: 1 | 2 | 3; className?: string }) {
  const lc = clamp === 1 ? "line-clamp-1" : clamp === 2 ? "line-clamp-2" : clamp === 3 ? "line-clamp-3" : "";
  return (
    <div data-testid="guided-you-wrote" className={`flex min-w-0 flex-col gap-[3px] ${className}`}>
      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{label}</span>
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

/** The player's words above the wait (Hugh R5: the picks themselves are already in the tracker above, so no picks line). */
function WordsLine({ run }: { run: GuidedState }) {
  const words = wordsOf(run);
  return words ? <YouWrote text={words} clamp={2} /> : null;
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
      <WordsLine run={run} />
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

type StepKey = (typeof GUIDED_STAGES)[number];
const STEP_INK = { done: "var(--accent)", now: "var(--accent)", next: "var(--border-strong)" } as const;

/** What a finished step found, in its row's words, or null when the run wrote nothing for it. */
function foundOf(step: StepKey, f: StageFacts): string | null {
  const w = copy.staged.found;
  if (step === "pool") return f.candidates == null ? null : [w.pool(f.candidates), ...(f.spare ? [w.poolSpare(f.spare)] : [])].join(" · ");
  if (step === "reading") return f.themes && f.themes.length > 0 ? w.reading(f.themes) : null;
  if (step === "drafting") return f.cards == null ? null : w.drafting(f.cards);
  if (step === "checking") {
    if (f.swaps == null) return null;
    const swaps = f.swaps === 0 ? w.checkingNone : f.swaps === 1 ? w.checkingOne : w.checking(f.swaps);
    return f.combosBroken ? `${swaps} · ${f.combosBroken === 1 ? w.combosOne : w.combos(f.combosBroken)}` : swaps;
  }
  return f.lands == null ? null : w.lands(f.lands);
}

/** The clock's milliseconds, for the slow line: ticks with the shown clock. */
function useElapsed(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now - startedAt;
}

/**
 * The share of its segment the step the run is on draws: it creeps toward full over the step's usual time and never gets there
 * (loading bars never fill). Counted from when this page saw the step begin (a step reached before the page opened counts from
 * the opening); ticks each second.
 */
function useStepCreep(at: number, usualMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  const [reached, setReached] = useState(() => ({ at, t: now }));
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (reached.at !== at) setReached({ at, t: now });
  return creep(now - (reached.at === at ? reached.t : now), usualMs);
}

/**
 * Guided v2's wait (addendum-guided-wait W1 to W6): one box with the clock, the run's head and the bar, then a row per step. A done row
 * says what the step found, so the deck takes shape on screen; the step it is on says why it takes the time it does. The bar's segments
 * are each step's usual share, filled as steps finish: it never runs ahead of the run. Lost (two reads failed) adds one quiet line; the
 * run itself is never in doubt, it runs on the server.
 */
function StagedWait({ run, deckName, lost }: { run: GuidedState; deckName: string; lost: boolean }) {
  const startedAt = run.createdAt.getTime();
  const clock = useClock(startedAt);
  const slow = useElapsed(startedAt) > GUIDED_SLOW_MS;
  const sweepRef = useAiSweepRef();
  const s = copy.staged;
  // No step written yet (the run has just begun, or the stage write failed): the first row is the one running.
  const at = run.stage ? GUIDED_STAGES.indexOf(stageRow(run.stage)) : 0;
  const nowShare = useStepCreep(at, STAGE_SECONDS[GUIDED_STAGES[at] ?? "pool"] * 1000);
  const facts = run.stageFacts ?? {};
  const commander = run.commanderName ?? s.commander;
  const stateOf = (i: number): RowState => (i < at ? "done" : i === at ? "now" : "next");
  const nowName = (k: StepKey) => (k === "reading" ? s.steps.reading.now(commander) : s.steps[k].now);
  return (
    <div className="flex flex-col gap-[14px]" aria-busy="true">
      <WordsLine run={run} />
      <div ref={sweepRef} className="ai-sweep flex flex-col gap-[10px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[12px_14px]">
        <p className="m-0 flex flex-wrap items-baseline gap-x-[10px] text-[13px] text-[color:var(--fg-body)]">
          <span aria-hidden className="font-mono text-[13px] font-semibold text-[color:var(--fg)]">{clock}</span>
          <span className="font-mono text-[12px] text-[color:var(--fg-muted)]">{slow ? s.slow : s.usual}</span>
        </p>
        {/* The bar: one segment per step at its usual share. Done segments fill; the one the run is on creeps and never fills. */}
        <span aria-hidden className="flex h-[4px] w-full gap-[3px]">
          {GUIDED_STAGES.map((k, i) => (
            <span key={k} className="relative h-full overflow-hidden rounded-full bg-[color:var(--border)]" style={{ flex: `${STAGE_SECONDS[k]} 1 0` }}>
              {i <= at && <span className={"absolute inset-y-0 left-0 rounded-full bg-[color:var(--accent)]" + (i === at ? " transition-[width] duration-1000 ease-linear motion-reduce:w-[45%]! motion-reduce:transition-none" : "")}
                style={{ width: i < at ? "100%" : `${Math.round(nowShare * 100)}%` }} />}
            </span>
          ))}
        </span>
        <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{s.leave(deckName)}</p>
        {lost && <p role="status" className="m-0 font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)]">{s.lost}</p>}
      </div>
      {/* The live region is the steps: a step reached or finished is read out once, by its own row's text. The clock stays out of it. */}
      <ol role="status" className="m-0 flex list-none flex-col gap-[2px] p-0">
        {GUIDED_STAGES.map((k, i) => {
          const st = stateOf(i);
          const found = st === "done" ? foundOf(k, facts) : null;
          return (
            <li key={k} aria-current={st === "now" ? "step" : undefined} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-[12px] gap-y-[2px] py-[7px]">
              <span aria-hidden className={"mt-[1px] flex h-[18px] w-[18px] items-center justify-center rounded-full font-mono text-[10px] "
                + (st === "done" ? "bg-[color:var(--accent)] text-[color:var(--bg)]" : st === "now" ? "text-[color:var(--accent-text)]" : "border border-solid")}
                style={st === "next" ? { borderColor: STEP_INK.next } : undefined}>
                {st === "done" ? "✓" : st === "now" ? <PendingMark /> : null}
              </span>
              <span className={"text-[13.5px] leading-[1.4] " + (st === "next" ? "text-[color:var(--fg-faint)]" : st === "now" ? "font-semibold text-[color:var(--fg)]" : "text-[color:var(--fg-body)]")}>
                {nowName(k)}<span className="sr-only">{copy.stateSr[st]}</span>
              </span>
              {found && <span className="col-start-2 font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)]">{found}</span>}
              {st === "now" && <span className="col-start-2 text-[12px] leading-[1.5] text-[color:var(--fg-muted)]">{s.steps[k].why}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function FailedView({ run, deckName }: { run: GuidedState; deckName: string }) {
  return (
    <div className="flex flex-col gap-[10px]">
      <WordsLine run={run} />
      <p role="alert" className="m-0 font-mono text-[11.5px] leading-[1.55]" style={{ color: "var(--danger)" }}>{run.kind === "draft" ? copy.failed.v2.line : copy.failed.line}</p>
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
function Plays({ plan, deckName, strategyKey, example }: { plan: RunPlan; deckName: string; strategyKey: string; example: boolean }) {
  const art: FindingArt = new Map(Object.values(plan.cards).map((c) => [c.oracleId, { name: c.name, imageUri: c.imageUri }]));
  const content = { primer: { strategy: plan.stages }, cards: plan.cards, alternate: null, backup: null } as unknown as CheckedSynopsis;
  const text = (t: string) => t.replace(/\[\[([^\[\]]+)\]\]/g, "$1");
  return (
    <section className="flex flex-col gap-[12px]">
      <div className="flex items-center gap-[10px]">
        <span className="flex h-[32px] w-[32px] flex-none items-center justify-center rounded-full bg-[color:var(--elevated)] text-[color:var(--accent-text)]"><StrategyIcon strategy={strategyKey as StrategyKey} size={18} /></span>
        <span className="flex min-w-0 flex-col gap-[2px]">
          <h3 className="m-0 font-sans text-[15px] font-semibold text-[color:var(--fg)]">{copy.result.plays(deckName)}</h3>
          <span className="text-[12px] leading-[1.45] text-[color:var(--fg-muted)]">{example ? copy.result.playsLineExample : copy.result.playsLine}</span>
        </span>
      </div>
      <GamePlan content={content} art={art} text={text} basedOn={() => null} alternateBasedOn={null} />
    </section>
  );
}

/** Exported for the landing demo's Guided build step, which draws the result without its window. */
export function ResultView({ run, deckName, example = false }: { run: GuidedState; deckName: string; example?: boolean }) {
  const p = runPicks(run);
  const short = run.state === "short";
  const words = wordsOf(run);
  const h = run.heldBuys;
  // Guided polish T2: `built` from the deck's fill passes, `plan` from the run's own reply (no extra call), read beside a finished run.
  const built = run.built ?? null;
  const plan = run.plan ?? null;
  const held = !h || h.decks.length === 0 ? null : h.decks.length === 1 ? copy.result.heldIn(h.count, h.decks[0]) : copy.result.heldAcross(h.count, h.decks.length);
  // Guided v2 (addendum-ready-trust): a draft run that stored its themes reads them instead of Sharpened and Built; What we weighed
  // needs its facts, What's in the 99 its roles (an older v2 run may hold neither: STATES "no facts stored").
  const v2 = run.themes && run.themes.length > 0 ? { themes: run.themes, facts: run.facts ?? null, roles: run.roles ?? null } : null;
  const wins = v2?.roles ? winCards(v2.roles, v2.facts?.winCons ?? []) : [];
  // A draft makes the whole deck, so its To buy is the whole deck's, read live as Shopping reads it (D1); the run's own total otherwise.
  const buyCents = v2 && run.toBuy ? run.toBuy.cents : (run.buyTotalCents ?? 0);
  const buy = buyCents > 0 ? dollars(buyCents) : null;
  const w = copy.result.weighed;
  const money = run.poolMode === "owned" ? w.moneyOwned
    : run.poolMode === "budget" && run.budgetCents ? (example ? w.moneyBudgetExample : w.moneyBudget)(dollars(buyCents), dollars(run.budgetCents))
    : w.money(dollars(buyCents), dollars(CARD_CAP_CENTS));
  // The bracket is a target (Hugh, 2026-12-22): a miss says so only when a limit the player set caused it.
  const reach = v2?.facts?.reach;
  const plays = reach && !reach.reached && reach.plays !== undefined ? reach.plays : p.bracket;
  // Only short of it: a deck past its bracket is code's doing, never the player's limit.
  const missedWhy = plays >= p.bracket || !reach?.heldBy ? null
    : reach.heldBy === "owned" ? (p.bracket === 4 ? w.missedWhy.ownedHigh : w.missedWhy.ownedClash)
    : reach.heldBy === "cap" ? w.missedWhy.cap(p.bracket, dollars(CARD_CAP_CENTS))
    : reach.heldBy === "budget" ? (p.bracket === 4 ? w.missedWhy.budgetHigh : w.missedWhy.budgetClash)(dollars(run.budgetCents ?? 0))
    : w.missedWhy.words(p.bracket);
  const playsKey = v2 ? (v2.themes[0]!.key ?? run.strategyKey) : run.strategyKey;
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="grid grid-cols-2 gap-[2px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[3px] md:grid-cols-4">
        {v2 ? <ThemesFact themes={v2.themes} fallbackKey={run.strategyKey} /> : <Fact label={copy.result.facts.strategy}><span className="text-[color:var(--accent-text)]"><StrategyIcon strategy={run.strategyKey as StrategyKey} size={14} /></span>{run.strategyLabel}</Fact>}
        {/* Hugh 2026-12-20: the bracket's mark, then its name; no numeral. */}
        <Fact label={copy.result.facts.bracket}><span className="self-center"><BracketMark bracket={plays} px={22} /></span>{BRACKET_NAMES[plays]}</Fact>
        {!v2 && <Fact label={copy.result.facts.sharpened}>{run.pairs.length} <span className={SUB}>{copy.result.cards}</span></Fact>}
        <Fact label={copy.result.facts.toBuy}>{buy ? <span className={SUB + " text-[14px] font-semibold text-[color:var(--fg)]"}>{buy}</span> : copy.result.none}</Fact>
        {words && <YouWrote label={example ? copy.result.example.wrote : undefined} text={words} clamp={3} className="col-span-2 border-0 border-t border-solid border-[color:var(--border)] px-[12px] py-[8px] md:col-span-4" />}
      </div>
      {missedWhy && <MissedBracket picked={p.bracket} plays={plays} why={missedWhy} />}
      {/* Held copies L3 (H6): the run's buys that another deck holds, named. Under the facts, above the short line. */}
      {held && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{held}</p>}
      {short && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{run.kind === "draft" ? copy.result.shortV2 : copy.result.short(run.pairs.length, p.bracket)}</p>}
      {!v2 && built && <Built parts={built} strategy={run.strategyLabel} />}
      {plan && <Plays plan={plan} deckName={deckName} strategyKey={playsKey} example={example} />}
      <WinConditions cards={wins} />
      {v2?.facts && <Weighed facts={v2.facts} commanderName={run.commanderName ?? null} bracket={p.bracket} money={money} moneyLine={example ? w.moneyLineExample : undefined} winsShown={wins.length > 0} />}
      {v2?.roles && <KeyCards roles={v2.roles} shown={new Set([...Object.values(plan?.cards ?? {}), ...wins].map((c) => c.oracleId))} />}
      {v2?.roles && <Roles roles={v2.roles} lands={v2.facts?.lands.count ?? 0} basics={v2.facts?.lands.basics ?? 0} />}
    </div>
  );
}

export function GuidedRunDialog({ deckId, deckName, g, onClose, revisit = false, example = false }: {
  deckId: string;
  deckName: string;
  /** The run as the caller reads it (`useGuidedRun`): the page's line and this window share one read. */
  g: GuidedRun;
  onClose: () => void;
  /** Opened again from the deck's Guided build mark (M2): titled as a look back, dated, and its press closes onto the deck. */
  revisit?: boolean;
  /** New deck's example build: titled as one, with whose cards it was priced from, and its press closes onto New deck. */
  example?: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useDialogA11y(dialog, onClose, { initialFocusRef: closeRef });
  const drag = useSheetDrag(true, onClose);
  const inertRef = useInertWhileOpen(true);
  const visible = useVisualViewportFrame();
  return (
    <div ref={inertRef} className={`fixed inset-0 ${VV_FRAME} z-50 flex flex-col justify-end md:justify-center md:px-[16px]`} style={visible}>
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-[rgba(16,13,10,0.74)]" />
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} data-guided-example={example || undefined} tabIndex={-1} style={drag.style} className={`relative z-10 mx-auto flex h-[calc(100dvh-24px)] w-full flex-col gap-[14px] overflow-hidden rounded-[16px_16px_0_0] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-[10px_18px_18px] ${HELD_WIDE} md:max-w-[720px] md:rounded-[14px] md:p-[24px_24px_20px]`}>
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} />
        <RunFrame deckId={deckId} deckName={deckName} g={g} titleId={titleId} revisit={revisit} example={example} onOpenDeck={revisit || example ? onClose : undefined}
          close={<button ref={closeRef} type="button" onClick={onClose} aria-label={copy.close} className="-mr-[10px] -mt-[10px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[15px] text-[color:var(--fg-muted)]">{"✕"}</button>} />
      </div>
    </div>
  );
}

/**
 * Guided v2 (addendum-guided-wait G1 to G4, proposal): the run in the deck's place. While a drafted build runs, the deck's page IS
 * the wait: no deck to edit underneath, nothing for the build to fit around. The shell stays, so the player can go anywhere and
 * come back to the same step. A finished build shows its result here once; `onOpenDeck` reveals the deck.
 */
export function GuidedRunPage({ deckId, deckName, g, onOpenDeck, opening = false }: {
  deckId: string; deckName: string; g: GuidedRun; onOpenDeck: () => void;
  /** Open was pressed while the built deck is still being read: the press keeps its look with the busy edge (Waits). */
  opening?: boolean;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} data-guided-page={g.run.state} className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-[14px] px-[16px] pt-[18px] pb-[24px] md:px-[24px] md:pt-[32px]">
      <RunFrame deckId={deckId} deckName={deckName} g={g} titleId={titleId} onOpenDeck={onOpenDeck} opening={opening} page />
    </section>
  );
}

/** The retry's cost line: a drafted run (v2) retries at `GUIDED_V2_UNITS`, a swaps run at `GUIDED_UNITS`. */
function retryLine(run: GuidedState): string {
  const f = run.kind === "draft" ? copy.failed.v2 : copy.failed;
  return wordsOf(run) ? f.retryLineWords : f.retryLine;
}

/** M3's date: "Dec 21", in the reader's own zone (the window draws on the client only, after a press). */
const BUILT_ON = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

function RunFrame({ deckId, deckName, g, titleId, close = null, onOpenDeck, opening = false, page = false, revisit = false, example = false }: {
  deckId: string; deckName: string; g: GuidedRun; titleId: string; close?: ReactNode; onOpenDeck?: () => void; opening?: boolean; page?: boolean; revisit?: boolean; example?: boolean;
}) {
  const { run } = g;
  // The window's stage: a run out is a wait; a run that finished (kept its charge or short) is the result. No Overview is written for it
  // (Hugh, 2026-11-21), so there is no stage between.
  const stage: "wait" | "failed" | "result" = run.state === "running" ? "wait" : run.state === "failed" ? "failed" : "result";
  // The result (or the failed run) takes the wait's place in the same box, or on the same page: either opens at its top.
  const body = useDiscardedScroll<HTMLDivElement>([stage]);
  useWindowTop(stage, page);
  const heldLine = stage === "wait";
  const openHref = `/decks/${deckId}`;
  // On the page the deck is under this frame: its open press reveals it rather than navigating to the same address.
  const openDeck = (label: ReactNode, cls: string) => onOpenDeck
    ? <button type="button" onClick={() => !opening && onOpenDeck()} {...waiting(opening)} className={`${cls} cursor-pointer`}>{label}</button>
    : <Link href={openHref} className={cls}>{label}<PendingReporter href={openHref} /></Link>;
  const Title = page ? "h1" : "h2";
  return (
    <>
        <div className="flex flex-none items-start justify-between gap-[12px]">
          <Title id={titleId} className={`m-0 min-w-0 flex-1 font-display font-normal text-[color:var(--fg)] ${page ? "text-[24px] md:text-[28px]" : "text-[20px]"}`}>{stage !== "result" ? copy.title(deckName) : example ? copy.result.example.title(deckName) : revisit ? copy.result.revisit.title(deckName) : copy.result.title(deckName)}</Title>
          {close}
        </div>
        {/* M3: the overview is the build as it landed; the deck may have moved on since. */}
        {revisit && stage === "result" && <p className="mb-0 -mt-[8px] flex-none font-mono text-[11px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.result.revisit.since(BUILT_ON.format(run.createdAt))}</p>}
        {example && <p className="mb-0 -mt-[8px] flex-none text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{copy.result.example.line(dollars(run.budgetCents ?? 0))}</p>}
        {stage !== "result" && <RunTracker run={run} />}
        <div className={page ? "flex flex-col" : "relative flex min-h-0 flex-1 flex-col"}>
          <div ref={body} className={page ? "flex flex-col gap-[16px]" : "-m-[6px] flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto overflow-x-hidden p-[6px]"}>
            {stage === "wait" && (run.kind === "draft" ? <StagedWait run={run} deckName={deckName} lost={g.lost} /> : <WaitView run={run} />)}
            {stage === "failed" && <FailedView run={run} deckName={deckName} />}
            {stage === "result" && <ResultView run={run} deckName={deckName} example={example} />}
          </div>
        </div>
        {heldLine && (
          <div className={FOOT}>
            {/* On the page nothing is pressable while it runs: the press only stood for the build in the window. */}
            {!page && (
              <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
                <button type="button" disabled className={`${ACCENT_PRESS} flex-1 md:flex-none`}>{copy.wait.pressing(run.strategyLabel)}</button>
              </div>
            )}
            <p className={FOOT_LINE}>{run.kind === "draft" ? copy.staged.held : copy.wait.held}</p>
          </div>
        )}
        {stage === "failed" && (
          <div className={FOOT}>
            <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
              <button type="button" onClick={() => !g.starting && g.retry()} {...waiting(g.starting)} className={`${ACCENT_PRESS} flex-[2] md:flex-none`}>
                <SteadyLabel hold={[copy.failed.retry, guidedBuildCopy.sheet.confirm.pressing]}>{g.starting ? guidedBuildCopy.sheet.confirm.pressing : copy.failed.retry}</SteadyLabel>
              </button>
              {openDeck(copy.failed.open, `${GHOST_PRESS} flex-1 md:flex-none`)}
            </div>
            <div className="flex flex-col gap-[4px] md:order-1 md:min-w-0 md:flex-1">
              <p className={FOOT_LINE.replace("md:order-1 ", "")}><CreditsText text={retryLine(run)} /></p>
              {g.refused && <p role="alert" className="m-0 font-mono text-[10.5px] leading-[1.5]" style={{ color: "var(--danger)" }}>{copy.failed.retryRefused}</p>}
            </div>
          </div>
        )}
        {stage === "result" && (
          <div className={FOOT}>
            <div className="flex md:order-2 md:ml-auto">
              {openDeck(example ? copy.result.example.back : revisit ? copy.result.revisit.back : copy.result.open(deckName), `${revisit || example ? GHOST_PRESS : ACCENT_PRESS} flex-1 md:flex-none`)}
            </div>
            {/* The first view only: from then on the deck's menu row is the way back. */}
            {page && run.kind === "draft" && <p className={FOOT_LINE}>{copy.result.again(guidedBuildCopy.menu.row)}</p>}
          </div>
        )}
    </>
  );
}
