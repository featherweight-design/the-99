"use client";

// The guided build's finished result, props in and JSX out: the run's window draws it (`guided-run-view.tsx`), and so does the landing
// demo's Guided build step. Nothing here reads a deck, starts a run or calls an action, so a signed-out page can draw it
// (`scripts/lib/public-reads.mjs`).
import { useId, useState, type ReactNode } from "react";
import { BRACKET_NAMES } from "../../../lib/copy/deck-analysis";
import { dollars } from "../../../lib/copy/dollars";
import { CARD_CAP_CENTS } from "../../../lib/precons/upgrade/constants";
import { strategyIdeasCopy } from "../../../lib/copy/strategy-ideas";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { GuidedState } from "../../../lib/guided/store";
import type { StrategyKey } from "../../../lib/strategy/score";
import { CardSet } from "../../cards/card-detail-context";
import { Chevron } from "../../ui/chevron";
import { StrategyIcon } from "../strategy-icon";
import { BracketMark } from "../bracket-mark";
import { KeyCards, MissedBracket, Roles, ThemesFact, Weighed, WinConditions } from "./guided-ready-v2";
import { RoleTile } from "./guided-role-tile";
import { HoverPreviewProvider } from "../hover-preview";
import { GamePlan } from "../synopsis-stages";
import type { FindingArt } from "../receipt-modal";
import type { BuiltPart, RunPlan } from "../../../lib/guided/ready";
import type { CheckedSynopsis } from "../../../lib/synopsis/types";
import { winCards, type ReadyStrategy } from "../../../lib/guided/ready-v2";
import { directionShown } from "../../../lib/guided/sheet";

const copy = guidedBuildCopy.run;

/** D8: the run's words as drawn back, or null when it was given none. */
export const wordsOf = (run: GuidedState) => (run.direction ? directionShown(run.direction) || null : null);

/** D8: Help me choose's *You wrote*: the mono label, then the words quoted whole (clamped where room is short). */
export function YouWrote({ text, clamp, className = "", label = copy.wrote }: { text: string; label?: string; clamp?: 1 | 2 | 3; className?: string }) {
  const lc = clamp === 1 ? "line-clamp-1" : clamp === 2 ? "line-clamp-2" : clamp === 3 ? "line-clamp-3" : "";
  return (
    <div data-testid="guided-you-wrote" className={`flex min-w-0 flex-col gap-[3px] ${className}`}>
      <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{label}</span>
      <p className={`m-0 ${lc} text-[13.5px] leading-[1.5] text-[color:var(--fg)] [overflow-wrap:anywhere] [text-wrap:pretty]`}>{`\u201c${text}\u201d`}</p>
    </div>
  );
}

/** The pick's words, for the picks line and the tracker's cells. */
export function runPicks(run: GuidedState) {
  return {
    strategy: run.strategyLabel,
    bracket: run.bracketTarget as 2 | 3 | 4 | 5,
    pool: copy.pool[run.poolMode],
  };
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
      <HoverPreviewProvider>
        <GamePlan content={content} art={art} text={text} basedOn={() => null} alternateBasedOn={null} />
      </HoverPreviewProvider>
    </section>
  );
}

const STRATEGY_LINK = "inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-[7px] border-0 bg-transparent p-0 font-sans text-[13px] text-[color:var(--accent-text)] md:min-h-[32px]";
const STRATEGY_TILES = 6;
/** The strategy the player picked, after the build: which of its cards are in, why the others are not, and how to play it. */
function StrategySection({ strategy: s }: { strategy: ReadyStrategy }) {
  const r = strategyIdeasCopy.ready;
  const [all, setAll] = useState(false);
  const [how, setHow] = useState(false);
  const id = useId();
  const missing = s.of - s.cards.length;
  const line = missing === 0 ? r.all(s.of) : [r.some(s.cards.length, s.of), ...(s.out ? [r.out[s.out](missing, s.cards.length === 0, dollars(CARD_CAP_CENTS))] : [])].join(" ");
  const notes = [[strategyIdeasCopy.early, s.early], [strategyIdeasCopy.stops, s.catch]].filter(([, text]) => text);
  return (
    <section data-testid="guided-strategy" aria-labelledby={`${id}-name`} className="flex flex-col gap-[12px] rounded-[12px] border border-solid border-[color:color-mix(in_oklab,var(--accent)_45%,var(--border))] bg-[color:var(--surface-sunken)] p-[14px] md:p-[16px]">
      <div className="flex flex-col gap-[3px]">
        <span className={KICK}>{r.head[s.kind]}</span>
        <h3 id={`${id}-name`} className="m-0 font-sans text-[15px] font-semibold leading-[1.35] text-[color:var(--fg)]">{s.name}</h3>
        <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-body)]">{line}</span>
      </div>
      {s.cards.length > 0 && (
        <CardSet cards={s.cards.map((c) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri ?? undefined }))}>
          <ul id={`${id}-cards`} className="m-0 grid list-none grid-cols-3 gap-x-[10px] gap-y-[12px] p-0 md:grid-cols-6">{(all ? s.cards : s.cards.slice(0, STRATEGY_TILES)).map((c) => <RoleTile key={c.oracleId} card={c} />)}</ul>
        </CardSet>
      )}
      {how && (
        <div id={`${id}-how`} className="grid gap-[12px] border-0 border-t border-solid border-t-[color:var(--border)] pt-[12px] md:grid-cols-2 md:gap-[20px]">
          {notes.map(([k, text]) => <div key={k} className="flex flex-col gap-[4px]"><span className={KICK}>{k}</span><p className="m-0 text-[13px] leading-[1.6] text-[color:var(--fg-body)]">{text}</p></div>)}
        </div>
      )}
      {(notes.length > 0 || s.cards.length > STRATEGY_TILES) && (
        <div className="-my-[6px] flex flex-wrap items-center justify-between gap-x-[16px]">
          {notes.length > 0 && <button type="button" aria-expanded={how} aria-controls={`${id}-how`} onClick={() => setHow(!how)} className={STRATEGY_LINK}>{how ? r.less : r.how}<Chevron kind="disclosure" open={how} /></button>}
          {s.cards.length > STRATEGY_TILES && <button type="button" aria-expanded={all} aria-controls={`${id}-cards`} onClick={() => setAll(!all)} className={`${STRATEGY_LINK} underline underline-offset-2`}>{all ? r.showFewer : r.showAll(s.cards.length)}</button>}
        </div>
      )}
    </section>
  );
}

/** The result, in the run's window and in the landing demo's Guided build step (which has no window). */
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
    : p.bracket === 5 ? w.missedWhy.beyond
    : reach.heldBy === "owned" ? (p.bracket === 4 ? w.missedWhy.ownedHigh : w.missedWhy.ownedClash)
    : reach.heldBy === "cap" ? w.missedWhy.cap(p.bracket, dollars(CARD_CAP_CENTS))
    : reach.heldBy === "budget" ? (p.bracket === 4 ? w.missedWhy.budgetHigh : w.missedWhy.budgetClash)(dollars(run.budgetCents ?? 0))
    : w.missedWhy.words(p.bracket);
  // From the run's own copy, so an old result still names its strategy once the stored ideas are rewritten.
  const planned = run.strategies?.find((s) => s.kind === "build");
  const beside = run.strategies?.find((s) => s.kind === "add");
  const playsKey = v2 ? (v2.themes[0]!.key ?? run.strategyKey) : run.strategyKey;
  return (
    <div className="flex flex-col gap-[16px]">
      <div className="grid grid-cols-2 gap-[2px] rounded-[10px] bg-[color:var(--surface-sunken)] p-[3px] md:grid-cols-4">
        {planned ? <div className="col-span-2 min-w-0"><Fact label={strategyIdeasCopy.ready.plan}><span className="min-w-0 truncate">{planned.name}</span></Fact></div> : v2 ? <ThemesFact themes={v2.themes} fallbackKey={run.strategyKey} /> : <Fact label={copy.result.facts.strategy}><span className="text-[color:var(--accent-text)]"><StrategyIcon strategy={run.strategyKey as StrategyKey} size={14} /></span>{run.strategyLabel}</Fact>}
        {/* Hugh 2026-12-20: the bracket's mark, then its name; no numeral. */}
        <Fact label={copy.result.facts.bracket}><span className="self-center"><BracketMark bracket={plays} px={22} /></span>{BRACKET_NAMES[plays]}</Fact>
        {!v2 && <Fact label={copy.result.facts.sharpened}>{run.pairs.length} <span className={SUB}>{copy.result.cards}</span></Fact>}
        <Fact label={copy.result.facts.toBuy}>{buy ? <span className={SUB + " text-[14px] font-semibold text-[color:var(--fg)]"}>{buy}</span> : copy.result.none}</Fact>
        {beside && (
          <div className="col-span-2 flex min-w-0 flex-col gap-[3px] border-0 border-t border-solid border-[color:var(--border)] px-[12px] py-[8px] md:col-span-4">
            <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">{strategyIdeasCopy.ready.also}</span>
            <span className="truncate text-[14px] font-semibold text-[color:var(--fg)]">{beside.name}</span>
          </div>
        )}
        {words && <YouWrote label={example ? copy.result.example.wrote : undefined} text={words} clamp={3} className="col-span-2 border-0 border-t border-solid border-[color:var(--border)] px-[12px] py-[8px] md:col-span-4" />}
      </div>
      {missedWhy && <MissedBracket picked={p.bracket} plays={plays} why={missedWhy} />}
      {/* Held copies L3 (H6): the run's buys that another deck holds, named. Under the facts, above the short line. */}
      {held && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{held}</p>}
      {short && <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">{run.kind === "draft" ? copy.result.shortV2 : copy.result.short(run.pairs.length, p.bracket)}</p>}
      {!v2 && built && <Built parts={built} strategy={run.strategyLabel} />}
      {run.readyStrategies?.map((s) => <StrategySection key={s.id} strategy={s} />)}
      {plan && <Plays plan={plan} deckName={deckName} strategyKey={playsKey} example={example} />}
      <WinConditions cards={wins} />
      {v2?.facts && <Weighed facts={v2.facts} commanderName={run.commanderName ?? null} bracket={p.bracket} money={money} moneyLine={example ? w.moneyLineExample : undefined} winsShown={wins.length > 0} />}
      {v2?.roles && <KeyCards roles={v2.roles} shown={new Set([...Object.values(plan?.cards ?? {}), ...wins].map((c) => c.oracleId))} />}
      {v2?.roles && <Roles roles={v2.roles} lands={v2.facts?.lands.count ?? 0} basics={v2.facts?.lands.basics ?? 0} />}
    </div>
  );
}
