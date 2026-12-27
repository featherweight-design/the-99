"use client";

// Upgrade this precon's flow (handoff R2d): a drawer on a phone, a 720-wide dialog on desktop, S1's chrome. It opens on what to expect, then walks
// Commander, Bracket and Strategy, one step at a time. The foot holds one primary press that names the next step; at Strategy it is the confirm.
// A step with one option is skipped and its pick made for the player. The confirm runs the upgrade (`onConfirm`); the wait, the failed run and the
// result are the flow's other stages, chosen by `view`. A result starts a deck (`onStart`, the precon page) or, on the deck page, applies its swaps to
// the deck (`apply`, addendum A2c): the same flow, with the intro's last line and the result's press in the deck's words.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useDialogA11y } from "../../../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../../../lib/a11y/inert-page";
import { useVisualViewportFrame, VV_FRAME } from "../../../ui/visual-viewport";
import { creditCount, creditSpent } from "../../../../lib/model/credit-line";
import { runFunding } from "../../../../lib/model/allowance-rule";
import { startHold } from "../../../../lib/tuning/v2/hold";
import { creditsCopy } from "../../../../lib/copy/credits";
import { dropPicks, keepPicks, takeKeptPicks } from "../../../../lib/precons/upgrade/kept-picks";
import { BRACKET_NAMES } from "../../../../lib/copy/deck-analysis";
import { preconUpgradeCopy, preconUpgradeDeckCopy } from "../../../../lib/copy/precon-upgrade";
import { complete, choose, commanderOf, impliedPicks, pickSteps, sameRun, strategiesFor, type FlowStep, type PickStep, type Picks, type RunView } from "../../../../lib/precons/upgrade/flow";
import type { UpgradePanel } from "../../../../lib/precons/upgrade/run";
import type { UpgradePicks } from "../../../../lib/precons/upgrade/apply";
import type { SuggestedChangesPress } from "../../suggested-changes-run";
import { picksOf, type UpgradeActionDeps } from "./upgrade-lines";
import { markUpgradeSeenAction, pickUpgradeLineAction, upgradeSetBracketAction } from "../../../../lib/precons/upgrade/actions";
import { CreditsText } from "../../../ui/credits-text";
import { HELD_WIDE } from "../../../ui/held-height";
import { useScreenScroll } from "../../../ui/scroll-reset";
import { useSheetDrag } from "../../../ui/sheet-drag";
import { GRAB_AREA, SheetGrabber } from "../../../ui/sheet-grabber";
import { CardMissSlot } from "../../../ui/card-miss-slot";
import { captureClientError } from "../../../../lib/sentry/capture-client";
import { IntroStep } from "./intro-step";
import { BracketStep, CommanderStep, StrategyStep, type UpgradeArt } from "./pick-steps";
import { StepTracker } from "./step-tracker";
import { ResultView, leadOf, runDay } from "./result-view";
import { HistoryView } from "./history-view";
import { LastRun, lastRun } from "./run-row";
import { FailedView, WaitView } from "./wait-view";
import { GhostButton, PRIMARY } from "../../../ui/button";
import { waiting } from "../../../ui/pending-mark";

const copy = preconUpgradeCopy;
// The foot's press is the shared primary (bone, `PRIMARY`; unavailable is its 0.5 dim), Back the shared secondary
// (`GhostButton`). Their size is the flow's own. Nothing in the foot only closes: the title row's bare ✕ is the one way out,
// on every step and at both widths (addendum A3, call 3).
const PRESS_SIZE = "h-[46px] rounded-[8px] px-[16px] text-[13px] md:h-[40px]";
const PRIMARY_PRESS = `${PRESS_SIZE} cursor-pointer border-0 font-sans font-semibold disabled:cursor-default ${PRIMARY}`;
const bracketName = (b: 2 | 3 | 4) => BRACKET_NAMES[b];

/** The deck page's Apply (addendum A2c): the version the swaps' commit makes, the press, and whether one is in flight. */
export type FlowApply = { nextVersion: number; onApply: (runId: string, picks: UpgradePicks) => void; pending: boolean; /** Per run: why its swaps can't apply (it no longer fits, a cut is locked). */ refusals: Record<string, string> };

/** The run's own pick store and set bracket read. The result view takes its actions as a prop so the landing demo, which draws it, imports no server action. */
const LIVE_LINE_ACTIONS: UpgradeActionDeps = {
  pick: (runId, lineId, picked) => pickUpgradeLineAction(runId, lineId, picked),
  setBracket: (fileName, runId, adds, cuts) => upgradeSetBracketAction(fileName, runId, adds, cuts),
};

export function UpgradeFlow({ fileName, precon, panel, art, onClose, onConfirm, onRetry, view = { kind: "none" }, onStart, apply, onReread, onSeen, onPicked }: {
  /** The precon file the run belongs to: the key the picks are kept under while the player is at Credits (G22). */
  fileName: string;
  precon: string;
  panel: UpgradePanel;
  art: UpgradeArt;
  onClose: () => void;
  /** The run's press; absent draws the confirm off. */
  onConfirm?: (picks: { commander: string; bracket: number; strategy: string }) => void;
  /** Try again after a failed run: the same picks, a new run. */
  onRetry?: () => void;
  /** The run the flow shows: the picks (none), the wait, the failed run or a kept result. The caller remounts the flow (a key) when it moves. */
  view?: RunView;
  /** Starts a deck from the shown result with the adds and cuts picked (fresh start R2); absent draws the press off. */
  onStart?: (runId: string, picks: UpgradePicks) => void;
  /** A pick on the result was stored: the run's unpicked lines now, for the panel the flow reopens on (G28). */
  onPicked?: (runId: string, unpicked: string[]) => void;
  /** The deck page's mode: the result's press applies the swaps to the deck instead of starting one. */
  apply?: FlowApply;
  /** Reads the panel again. Asked once as the flow opens when it may be back from Credits (G22): picks were kept, or only more
   *  credits fund a run, so a lot bought there turns the press on even when the page came back from the browser's cache. */
  onReread?: () => void;
  /** A done result was shown and marked seen (G25): the caller's next press opens the start screen rather than this result. */
  onSeen?: (runId: string) => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const steps = useMemo(() => pickSteps(panel), [panel]);
  // Picks kept when the player left for Credits (addendum credits G22): the flow reopens at Strategy with them, over any kept
  // result, but never over a run in flight. Read once, on the press that mounts the flow.
  // Taken once: a close at Strategy, or any later open, starts as shipped (the picks serve one way back).
  const [kept] = useState(() => (view.kind === "wait" ? null : takeKeptPicks(fileName, panel)));
  const [picks, setPicks] = useState<Picks>(() => kept ?? impliedPicks(panel));
  const [step, setStep] = useState<FlowStep>(kept ? "strategy" : "intro");
  // Leaving the wait, the failure or the result for the picks (Try another strategy, a done cell of the tracker).
  const [left, setLeft] = useState(kept !== null);
  // A kept run opened from the same-picks ask shows as a result, free.
  const [opened, setOpened] = useState<string | null>(null);
  // History is a list of every kept run; a row opened from it shows the run with a way back to the list (`‹ History`).
  const [history, setHistory] = useState(false);
  const [fromHistory, setFromHistory] = useState(false);
  // A run opened from the start screen's `Your last upgrade` (addendum fresh start, call 2): `‹ Back` returns to the start screen.
  const [fromStart, setFromStart] = useState(false);
  // Opened from either list: no tracker and no History link, and the dashed note when the run is already in a deck (call 5).
  const fromList = fromHistory || fromStart;
  const newest = lastRun(panel.runs);
  const hasRuns = newest !== null;
  const resultId = opened ?? (view.kind === "results" ? view.runId : null);
  const shown = resultId ? panel.runs.find((r) => r.id === resultId) ?? null : null;
  // A result the panel does not hold (it moved on) falls back to the picks rather than drawing an empty result.
  const stage: "pick" | "wait" | "failed" | "results" | "history" = history ? "history" : opened ? (shown ? "results" : "pick") : left || view.kind === "none" || (view.kind === "results" && !shown) ? "pick" : view.kind;
  const shownLead = shown ? leadOf(panel, shown) : null;
  // A run made over another list than the box has now cannot start a deck (R3): its row is kept, and Start is off.
  const stale = shown !== null && (shown.listFp === null || shown.listFp !== panel.listFp);
  // The deck page's Apply refused this run for a reason that holds (A2c): the press stays off, with the line saying why.
  const refused = (apply && shown ? apply.refusals[shown.id] : undefined) ?? null;
  const body = useRef<HTMLDivElement>(null);
  useScreenScroll(body, `${stage}/${step}/${resultId}`);
  const [scrolls, setScrolls] = useState(false);
  const leave = () => {
    // Closed from the intro: forget picks a press of Get more credits kept without leaving the tab (G22).
    if (step === "intro") dropPicks(fileName);
    onClose();
  };
  const run = (p: { commander: string; bracket: number; strategy: string }) => {
    dropPicks(fileName);
    onConfirm?.(p);
  };
  // `Get more credits` leaves the flow: keep its picks for the way back (G22). A modified click opens Credits in another tab and
  // this flow stays, so nothing is kept.
  const toCredits = (e: { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; button: number }) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    keepPicks(fileName, picks);
  };
  // Opening the window focuses the ✕, as SocialModal's does (A3).
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogA11y(dialog, leave, { initialFocusRef: closeRef });
  const inertRef = useInertWhileOpen(true);
  const drag = useSheetDrag(true, leave);
  const visible = useVisualViewportFrame();

  const index = step === "intro" ? -1 : steps.indexOf(step);
  const nextStep = (steps[index + 1] ?? null) as PickStep | null;
  const prevStep = index > 0 ? steps[index - 1] : null;
  const lead = commanderOf(panel, picks.commander);
  const leadName = lead ? lead.cards.map((c) => c.name).join(" + ") : null;

  const pickLabel = (s: PickStep): string | null => {
    if (s === "commander") return leadName;
    if (s === "bracket") return picks.bracket === null ? null : `${picks.bracket} · ${bracketName(picks.bracket)}`;
    return strategiesFor(panel, picks.commander).find((x) => x.key === picks.strategy)?.label ?? null;
  };
  const cells = steps.map((s) => ({ step: s, pick: pickLabel(s) }));
  // The picks of the run on screen, for the tracker's done cells and the picks line.
  const runLead = shownLead ? shownLead.cards.map((c) => c.name).join(" + ") : commanderOf(panel, view.kind === "wait" || view.kind === "failed" ? view.picks.commander : null)?.cards.map((c) => c.name).join(" + ") ?? "";
  const runBracket = shown ? shown.bracketTarget : view.kind === "wait" || view.kind === "failed" ? view.picks.bracket : null;
  const runStrategy = shown
    ? shown.strategyLabel
    : view.kind === "wait" || view.kind === "failed" ? strategiesFor(panel, view.picks.commander).find((x) => x.key === view.picks.strategy)?.label ?? "" : "";
  const bracketLabel = runBracket === null ? "" : `${runBracket} · ${bracketName(runBracket as 2 | 3 | 4)}`;
  const runCells = steps.map((s) => ({ step: s, pick: s === "commander" ? runLead : s === "bracket" ? bracketLabel : runStrategy }));

  const here = step === "intro" ? null : step;
  const ready = here === null ? true : here === "commander" ? picks.commander !== null : here === "bracket" ? picks.bracket !== null : complete(picks);
  const funding = runFunding(panel.allowance, 2);
  const blocked = funding.source === "spent" || funding.source === "short" || panel.allowance.ownerShare === true || panel.allowance.paused === true;
  // Only more credits fund a run (addendum credits call 1, READINESS clarification 1), or a weekly free one days away: said on the intro and again at the press,
  // never as a reset time.
  const short = startHold(panel.allowance, 2) !== null;
  const weekly = panel.allowance.weekly === true;
  const payments = panel.allowance.payments === true;
  const same = sameRun(panel.runs, picks);

  // Possibly back from Credits: read the panel once more as the flow opens (G22). Mount only, by design.
  const reread = useRef(kept !== null || short);
  useEffect(() => {
    if (reread.current) onReread?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per open: the flow remounts on each press.
  }, []);

  // A done result on screen is seen: mark it once (only while its `seenAt` is null), so a run that landed is not offered as new again.
  const unseenId = stage === "results" && shown && shown.status === "done" && shown.seenAt === null ? shown.id : null;
  // Runs marked (or being marked) while this flow is open: leaving the result and coming back to it does not mark it again.
  // Any answer keeps the run marked ({ ok: false } is also "already seen"); a rejected call forgets it, so a later showing retries.
  const marked = useRef(new Set<string>());
  useEffect(() => {
    if (!unseenId || marked.current.has(unseenId)) return;
    const id = unseenId;
    marked.current.add(id);
    onSeen?.(id);
    markUpgradeSeenAction(id).catch((e) => { captureClientError("upgrade.seen", e); marked.current.delete(id); });
  }, [unseenId, onSeen]);

  // The drawn "scrolls on" cue: a fade and a mono label while a pick step has more below the fold. The review of changes draws none.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => setScrolls(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    for (const child of Array.from(el.children)) ro?.observe(child);
    return () => { el.removeEventListener("scroll", measure); ro?.disconnect(); };
  }, [step, picks.commander, picks.bracket, picks.strategy]);

  function pick(s: PickStep, value: string | number) {
    setPicks((p) => choose(p, s, value as string));
  }
  function next() {
    if (step === "intro") setStep(steps[0]);
    else if (nextStep) setStep(nextStep);
  }

  const foot = (() => {
    if (step === "intro") {
      // In the shortfall the body says it, so the standing line steps aside (call 1: once per screen).
      return { press: copy.flow.next(copy.flow.steps[steps[0]]), line: short ? null : copy.intro.standing(creditCount(panel.allowance)), off: false, onPress: next };
    }
    if (nextStep) {
      const none = step === "commander" ? copy.commander.none : copy.bracket.none;
      return { press: copy.flow.next(copy.flow.steps[nextStep]), line: ready ? null : none, off: !ready, onPress: next };
    }
    const strategy = strategiesFor(panel, picks.commander).find((x) => x.key === picks.strategy);
    if (!strategy || !complete(picks)) return { press: copy.strategy.none, line: null, off: true, onPress: next };
    const done = picks;
    // Weekly free credits can cover a run, so a weekly reader is never told a free credit covers 1.
    const few = weekly ? copy.strategy.shortWeekly : copy.strategy.freeOnly;
    return {
      press: copy.strategy.press(strategy.label),
      // The shortfall, at 1 credit and at 0, takes `freeOnly` with `Get more credits` under it while payments are on (calls 2 and 3;
      // the R2d board drew the link the build had left out). Every other blocked reader keeps the shipped line: a paid limit that
      // is shut, the owner's share or the pause is never answered by buying credits.
      line: blocked
        ? (short ? creditsCopy.withMore(few, payments) : funding.source === "short" ? few : creditSpent(panel.allowance))
        : copy.strategy.line(creditCount(panel.allowance)),
      off: blocked || !onConfirm,
      onPress: () => run(done),
    };
  })();

  // The result's press, in the lists' bar (fresh start R2, call 11): Start (precon page, no confirm) or Apply (deck page) with
  // the picked adds and cuts. Off, with its line said in the bar, over an old list or a refusal that holds; held while applying.
  const resultPress: SuggestedChangesPress | null = shown ? {
    label: (n) => (apply ? (apply.pending ? preconUpgradeDeckCopy.applying : preconUpgradeDeckCopy.apply(n)) : copy.results.start(n)),
    onPress: (adds, cuts) => (apply ? apply.onApply(shown.id, picksOf(adds, cuts)) : onStart?.(shown.id, picksOf(adds, cuts))),
    pending: apply?.pending ?? false,
    off: stale || refused !== null || (apply ? false : !onStart),
    note: stale ? (apply ? preconUpgradeDeckCopy.listChanged : copy.results.listChanged) : refused,
  } : null;
  // Try another strategy, after the lists (call 6): Strategy with the run's commander and bracket, as shipped.
  const another = shown ? (
    <GhostButton
      type="button"
      onClick={() => {
        if (shownLead) setPicks({ commander: shownLead.key, bracket: shown.bracketTarget as Picks["bracket"], strategy: null });
        setOpened(null);
        setFromHistory(false);
        setFromStart(false);
        setStep("strategy");
        setLeft(true);
      }}
      className={`${PRESS_SIZE} flex w-full flex-none items-center justify-center gap-[10px] md:w-fit md:self-end`}
    >
      {copy.results.another}
      <span className="border-y-0 border-r-0 border-l border-solid border-l-[color:var(--border-strong)] pl-[10px] font-mono text-[11px] font-normal text-[color:var(--fg-muted)]">{copy.results.anotherCost}</span>
    </GhostButton>
  ) : null;

  return (
    <div ref={inertRef} className={`fixed inset-0 ${VV_FRAME} z-50 flex flex-col justify-end md:justify-center md:px-[16px]`} style={visible}>
      <div aria-hidden="true" onClick={leave} className="absolute inset-0 bg-[color-mix(in_oklab,var(--bg)_72%,transparent)]" />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={drag.style}
        className={`anim-sheet-in-phone relative z-10 mx-auto flex h-[calc(100dvh-24px)] w-full flex-col gap-[14px] overflow-hidden rounded-[16px_16px_0_0] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-[10px_16px_16px] ${HELD_WIDE} md:max-w-[720px] md:rounded-[14px] md:p-[24px_24px_20px]`}
      >
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} />
        <div className="flex flex-none items-start justify-between gap-[12px]">
          <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
            {stage === "history" && <button type="button" onClick={() => setHistory(false)} className="min-h-[44px] w-fit cursor-pointer border-0 bg-transparent p-0 text-left font-sans text-[12.5px] font-medium text-[color:var(--accent-text)] md:min-h-0">{copy.history.backLink}</button>}
            {stage === "results" && fromHistory && <button type="button" onClick={() => { setOpened(null); setFromHistory(false); setHistory(true); }} className="min-h-[44px] w-fit cursor-pointer border-0 bg-transparent p-0 text-left font-sans text-[12.5px] font-medium text-[color:var(--accent-text)] md:min-h-0">{copy.history.back}</button>}
            {stage === "results" && fromStart && <button type="button" onClick={() => { setOpened(null); setFromStart(false); }} className="min-h-[44px] w-fit cursor-pointer border-0 bg-transparent p-0 text-left font-sans text-[12.5px] font-medium text-[color:var(--accent-text)] md:min-h-0">{copy.history.backLink}</button>}
            <h2 id={titleId} className="m-0 font-display text-[18px] leading-tight font-bold text-[color:var(--fg)] md:text-[19px]">{stage === "results" ? copy.flow.resultTitle : copy.flow.title(precon)}</h2>
          </div>
          {hasRuns && ((stage === "pick" && step === "intro") || (stage === "results" && !fromList)) && (
            <button type="button" onClick={() => setHistory(true)} className="flex min-h-[44px] flex-none cursor-pointer items-center gap-[6px] border-0 bg-transparent px-[2px] font-sans text-[12.5px] font-medium text-[color:var(--accent-text)] md:min-h-0">
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="flex-none">
                <path d="M8 2.2a5.8 5.8 0 1 1-5.6 4.3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M2 2.6v3.6h3.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M8 5v3.3l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {copy.history.link}
            </button>
          )}
          {/* SocialModal's bare ✕ (A3, call 1): no plate, 15px in --fg-muted, a 44 × 44 hit pulled to the row's padding edge, at both widths. */}
          <button
            ref={closeRef}
            type="button"
            onClick={leave}
            aria-label={copy.flow.close}
            className="-mr-[10px] -mt-[10px] flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-[15px] text-[color:var(--fg-muted)]"
          >
            {"✕"}
          </button>
        </div>
        {stage === "pick" && here !== null && <StepTracker cells={cells} current={here} onGo={(s) => setStep(s)} />}
        {stage !== "pick" && stage !== "history" && !(stage === "results" && fromList) && (
          <StepTracker
            cells={runCells}
            current={null}
            onGo={stage === "wait" ? undefined : (s) => {
              if (shown && shownLead) setPicks({ commander: shownLead.key, bracket: shown.bracketTarget as Picks["bracket"], strategy: shown.strategyKey.split("/")[2] ?? null });
              else if (view.kind === "failed" || view.kind === "wait") setPicks({ commander: view.picks.commander, bracket: view.picks.bracket, strategy: view.picks.strategy });
              setOpened(null);
              setFromHistory(false);
              setFromStart(false);
              setStep(s);
              setLeft(true);
            }}
          />
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
        {/* `overflow-x-hidden`: the result's pinned bar runs to the body's edge on a phone, as the board draws it, and never scrolls it sideways. */}
        <div ref={body} className="-m-[6px] flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto overflow-x-hidden overscroll-contain p-[6px]">
          {stage === "wait" && view.kind === "wait" && <WaitView lead={runLead} bracket={bracketLabel} strategy={runStrategy} startedAt={view.startedAt} />}
          {stage === "failed" && <FailedView lead={runLead} bracket={bracketLabel} strategy={runStrategy} />}
          {/* A run already in a deck, opened from a list: free to open, and its press stays live (a second deck from the same swaps is allowed). An unused run draws no note. */}
          {stage === "results" && shown && fromList && shown.deck && <p data-used-note className="m-0 rounded-[8px] border border-dashed border-[color:var(--border-strong)] p-[10px_12px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.history.usedNote(shown.deck.name)}</p>}
          {stage === "results" && shown && <ResultView panel={panel} run={shown} fileName={fileName} press={resultPress} after={another} onPicked={onPicked} lineActions={LIVE_LINE_ACTIONS} />}
          {stage === "history" && <HistoryView panel={panel} art={art} onOpen={(id) => { setOpened(id); setFromHistory(true); setFromStart(false); setHistory(false); }} />}
          {/* The start screen (call 2): the newest kept run above the intro's lead, when one is kept; the intro below is unchanged. */}
          {stage === "pick" && step === "intro" && newest && <LastRun panel={panel} art={art} run={newest} onOpen={() => { setOpened(newest.id); setFromStart(true); setFromHistory(false); }} />}
          {stage === "pick" && step === "intro" && <IntroStep versions={apply ? preconUpgradeDeckCopy.introVersions(apply.nextVersion) : undefined} short={short ? { payments, weekly } : undefined} onMore={toCredits} welcomeLeft={funding.source === "welcome" ? panel.allowance.welcome ?? 0 : 0} />}
          {stage === "pick" && step === "commander" && <CommanderStep options={panel.commanders} art={art} picked={picks.commander} onPick={(k) => pick("commander", k)} />}
          {stage === "pick" && step === "bracket" && <BracketStep boxBracket={panel.boxBracket} picked={picks.bracket} onPick={(b) => pick("bracket", b)} />}
          {stage === "pick" && step === "strategy" && lead && picks.bracket !== null && (
            <StrategyStep lead={leadName ?? ""} bracket={picks.bracket} options={lead.strategies} art={art} picked={picks.strategy} onPick={(k) => pick("strategy", k)} />
          )}
        </div>
        {scrolls && stage !== "results" && (
          <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[36px] items-end justify-center bg-gradient-to-t from-[color:var(--surface)] to-transparent pb-[2px] font-mono text-[9.5px] uppercase tracking-[0.06em] text-[color:var(--fg-faint)]">
            {copy.flow.scrolls}
          </span>
        )}
        </div>
        {stage === "history" ? (
          <div className="flex flex-none flex-col gap-[8px] md:flex-row md:items-center md:justify-between md:gap-[16px]">
            <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
              <button type="button" onClick={() => { setHistory(false); setOpened(null); setFromHistory(false); setFromStart(false); setPicks(impliedPicks(panel)); setLeft(true); setStep("intro"); }} className={`${PRIMARY_PRESS} flex-1 md:flex-none`}>{copy.history.newUpgrade}</button>
            </div>
            <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:order-1 md:flex-1"><CreditsText text={copy.history.cost(creditCount(panel.allowance))} /></p>
          </div>
        ) : stage === "wait" ? (
          <div className="flex flex-none flex-col gap-[8px] md:flex-row md:items-center md:justify-between md:gap-[16px]">
            <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
              {/* The run is out: the press waits (K1), its look kept and the busy edge drawn, rather than going unavailable. */}
              <button type="button" {...waiting(true)} className={`${PRIMARY_PRESS} flex-1 cursor-default! md:flex-none`}>{copy.strategy.press(runStrategy)}</button>
            </div>
            <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:order-1 md:flex-1">{copy.wait.held}</p>
          </div>
        ) : stage === "failed" ? (
          <div className="flex flex-none flex-col gap-[8px] md:flex-row md:items-center md:justify-between md:gap-[16px]">
            <div className="flex gap-[8px] md:order-2 md:flex-row-reverse">
              <button type="button" onClick={onRetry} disabled={!onRetry} className={`${PRIMARY_PRESS} flex-[2] md:flex-none`}>{copy.failed.retry}</button>
              <GhostButton type="button" onClick={() => { if (view.kind === "failed") setPicks({ commander: view.picks.commander, bracket: view.picks.bracket, strategy: view.picks.strategy }); setStep("strategy"); setLeft(true); }} className={`${PRESS_SIZE} flex-1 md:flex-none`}>{copy.flow.back}</GhostButton>
            </div>
            <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:order-1 md:flex-1">{copy.failed.retryLine}</p>
          </div>
        ) : stage === "results" ? (
          // The result's one press is in the lists' bar (call 11), and Try another strategy follows the lists: no foot.
          <CardMissSlot className="-mx-[16px] md:-mx-[24px]" />
        ) : step === "strategy" && same && complete(picks) && !blocked ? (
          <div className="flex flex-none flex-col gap-[10px]">
            <p className="m-0 text-[12.5px] leading-[1.55] text-[color:var(--fg-body)]">
              {copy.same.body(same.strategyLabel, leadName ?? "", picks.bracket, runDay(same.createdAt))}
            </p>
            <div className="flex gap-[8px] md:justify-end">
              <button type="button" disabled={!onConfirm} onClick={() => { if (complete(picks)) run(picks); }} className={`${PRIMARY_PRESS} flex-1 md:flex-none`}>{copy.same.run}</button>
              <GhostButton type="button" onClick={() => setOpened(same.id)} className={`${PRESS_SIZE} flex-1 md:flex-none`}>{copy.same.open(runDay(same.createdAt))}</GhostButton>
            </div>
          </div>
        ) : (
          // Phone: the press first, Back beside it (the intro's press alone, full width), the line under both. 1300: the line at the left of one row,
          // Back then the press at the right.
          <div className="flex flex-none flex-col gap-[8px] md:flex-row md:items-center md:justify-between md:gap-[16px]">
            {/* `md:ml-auto`: a foot with no line (the intro in the shortfall) keeps its presses at the right on desktop. */}
            <div className="flex gap-[8px] md:order-2 md:ml-auto md:flex-row-reverse">
              <button type="button" disabled={foot.off} onClick={foot.onPress} className={`${PRIMARY_PRESS} ${step === "intro" ? "flex-1" : "flex-[2]"} md:flex-none`}>{foot.press}</button>
              {step !== "intro" && (
                <GhostButton type="button" onClick={prevStep ? () => setStep(prevStep) : () => setStep("intro")} className={`${PRESS_SIZE} flex-1 md:flex-none`}>
                  {copy.flow.back}
                </GhostButton>
              )}
            </div>
            {foot.line && <p className="m-0 font-mono text-[10.5px] leading-[1.5] text-[color:var(--fg-faint)] md:order-1 md:min-w-0 md:flex-1"><CreditsText text={foot.line} onMore={toCredits} /></p>}
          </div>
        )}
      </div>
    </div>
  );
}
