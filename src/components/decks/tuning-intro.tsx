"use client";

// How to tune a deck, at the top of the Tuning landing (handoff `design_handoff_the99_tuning_hub/addendum-intro`, R5c,
// READINESS Yellow): four steps from a list to a tuned deck, where this deck is on each, and a press for each. Open until
// the reader's first Suggested changes run on any deck or Hide (the account's mark, `user_prefs.tuning_intro_seen_at`);
// folded to one line after, which still names this deck's next step. Opening it again is this view's own state: the mark
// never clears. The look is Help me choose's intro (`choose-intro.tsx`).
import { useState, useTransition, type ReactNode } from "react";

import { hideTuningIntro } from "../../app/decks/tuning-actions";
import { tuningIntroCopy as copy } from "../../lib/copy/tuning-intro";
import { captureClientError } from "../../lib/sentry/capture-client";
import type { StrategyKey } from "../../lib/strategy/score";
import { introSteps, type IntroFacts, type IntroStepState } from "../../lib/tuning/intro-steps";
import { noteAppScroll } from "../../lib/ui/reveal";
import { FadingImg } from "../ui/hydrated-art";
import { STRATEGY_HEADING_ID, StrategyRing } from "./strategy-block";
import { RING, type RingRow } from "./strategy-ring";
import { TUNING_TOOLS_HEAD_ID } from "./tuning-hub";

const PANEL =
  "relative rounded-[12px] border border-solid border-[color-mix(in_srgb,var(--accent)_55%,var(--border))] bg-[linear-gradient(90deg,color-mix(in_srgb,var(--accent)_10%,var(--surface)),var(--surface)_60%)]";

export type TuningIntroArt = {
  /** Step 1's fan: two of the deck's cards and the commander, drawn over them. */
  fan: { left: string | null; right: string | null; commander: string | null };
  /** Step 4's pair: a card of the deck, faded, and the card that would replace it. */
  pair: { out: string | null; in: string | null };
};

export type TuningIntroPresses = {
  /** Step 1 under or at the body size: the Deck tab. */
  onDeck: () => void;
  /** Step 1 over the body size: Proposed cuts. */
  onCuts: () => void;
  /** Step 2: the Games tab with its log form open. */
  onLogGame: () => void;
  /** Step 4 after a run: History. */
  onHistory: () => void;
};

export function TuningIntro({
  initiallyOpen,
  facts,
  hasStrategy,
  focus,
  ring,
  art,
  presses,
}: {
  /** No mark on the account (or the read failed): draw it open. */
  initiallyOpen: boolean;
  facts: IntroFacts;
  /** The deck's strategy box is on the landing, so `Choose ↓` has somewhere to land. */
  hasStrategy: boolean;
  focus: StrategyKey | null;
  /** The deck's own ring rows (`strategyRingRows`); empty draws the empty centre alone. */
  ring: readonly RingRow[];
  art: TuningIntroArt;
  presses: TuningIntroPresses;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [, startHide] = useTransition();
  const steps = introSteps(facts);

  if (!open) return <Folded facts={facts} steps={steps} onOpen={() => setOpen(true)} />;

  const hide = () => {
    setOpen(false);
    // The panel folds on the press; the mark is written behind it. A failed write folds it all the same.
    startHide(async () => {
      await hideTuningIntro().catch((e) => {
        captureClientError("tuning.intro-hide", e);
        return null;
      });
    });
  };

  const over = facts.built > facts.bodySize;
  const [one, two, three, four] = copy.steps;
  const cards: { press: ReactNode; picture: ReactNode }[] = [
    {
      picture: <Fan art={art.fan} />,
      press: over ? <Press onClick={presses.onCuts} label={one.pressOver} /> : <Press onClick={presses.onDeck} label={one.press} />,
    },
    { picture: <GameRow />, press: <Press onClick={presses.onLogGame} label={two.press} /> },
    {
      picture: <Ring rows={ring} focus={focus} />,
      press: hasStrategy ? <Press onClick={() => jump(STRATEGY_HEADING_ID)} label={focus ? three.pressDone : three.press} /> : null,
    },
    {
      picture: <Pair art={art.pair} />,
      press: facts.suggestedRan ? <Press onClick={presses.onHistory} label={four.pressDone} /> : <Press onClick={() => jump(TUNING_TOOLS_HEAD_ID)} label={four.press} />,
    },
  ];

  return (
    <section aria-labelledby="tuning-intro-title" data-tuning-intro="open" className={`${PANEL} p-[16px] md:p-[22px_24px_24px]`}>
      <button
        type="button"
        onClick={hide}
        className="absolute top-0 right-0 flex h-[44px] min-w-[44px] items-center justify-center px-[14px] font-mono text-[10.5px] text-[color:var(--fg-muted)] cursor-pointer bg-transparent border-0"
      >
        {copy.hide}
      </button>
      <p className="m-0 pr-[48px] font-mono text-[11px] uppercase tracking-[0.12em] text-[color:var(--accent-text)]">{copy.kicker}</p>
      <h2 id="tuning-intro-title" className="m-0 mt-[6px] font-display font-bold text-[19px] leading-[1.2] text-[color:var(--fg)] md:text-[23px]">
        {copy.title}
      </h2>
      <p className="m-0 mt-[8px] max-w-[720px] text-[15px] leading-[1.55] text-[color:var(--fg-muted)] md:text-[14.5px]">{copy.lead}</p>
      <div className="mt-[14px] flex items-center gap-[12px] font-mono text-[11px] text-[color:var(--fg-muted)]">
        <span aria-hidden className="flex w-[120px] gap-[4px] md:w-[180px]">
          {steps.states.map((s, i) => <i key={i} className={`block h-[5px] flex-1 rounded-[3px] ${SEGMENT[s]}`} />)}
        </span>
        <span>{copy.progress(steps.done)}</span>
      </div>
      <ol className="m-0 mt-[16px] grid list-none grid-cols-1 gap-[10px] p-0 md:mt-[20px] md:grid-cols-4 md:gap-[14px]">
        {cards.map((c, i) => (
          <Step key={copy.steps[i].title} n={i + 1} state={steps.states[i]} picture={c.picture} press={c.press} />
        ))}
      </ol>
    </section>
  );
}

const SEGMENT: Record<IntroStepState, string> = {
  done: "bg-[color:var(--success)]",
  next: "bg-[color:var(--accent)]",
  optional: "bg-transparent border border-dashed border-[color:var(--fg-faint)]",
  later: "bg-[color:var(--border-strong)]",
};

/** Scroll a landing heading into view, centred and instant so the phone's tab bar never covers it, and move focus to it. */
function jump(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  // Marked as the app's, so quick return does not read it as the reader scrolling and bring the phone header back.
  noteAppScroll();
  target.scrollIntoView({ block: "center" });
  target.focus({ preventScroll: true });
}

const TAG: Record<IntroStepState, { label: string; className: string }> = {
  done: { label: copy.state.done, className: "text-[color:var(--success)] border-[color:color-mix(in_srgb,var(--success)_50%,transparent)]" },
  next: { label: copy.state.next, className: "text-[color:var(--bg)] bg-[color:var(--accent)] border-[color:var(--accent)]" },
  optional: { label: copy.state.optional, className: "text-[color:var(--fg-muted)] border-dashed border-[color:var(--border-dashed)]" },
  later: { label: copy.state.then, className: "text-[color:var(--fg-faint)] border-[color:var(--border)]" },
};

const RING_NUMBER: Record<IntroStepState, string> = {
  done: "bg-[color:var(--success)] border-transparent text-[color:var(--bg)]",
  next: "border-[color:var(--accent)] text-[color:var(--accent-text)]",
  optional: "border-dashed border-[color:var(--fg-faint)] text-[color:var(--fg-muted)]",
  later: "border-[color:var(--border-strong)] text-[color:var(--fg-faint)]",
};

const BAND: Record<IntroStepState, string> = {
  done: "bg-[color:color-mix(in_srgb,var(--success)_9%,var(--bg))] border-b-[color:var(--border)]",
  next: "bg-[color:color-mix(in_srgb,var(--accent)_14%,var(--bg))] border-b-[color:color-mix(in_srgb,var(--accent)_40%,var(--border))]",
  optional: "bg-[color:var(--surface-sunken)] border-b-[color:var(--border)]",
  later: "bg-[color:var(--surface-sunken)] border-b-[color:var(--border)]",
};

function Step({ n, state, picture, press }: { n: number; state: IntroStepState; picture: ReactNode; press: ReactNode }) {
  const s = copy.steps[n - 1];
  const tag = TAG[state];
  const next = state === "next";
  return (
    <li
      data-intro-step={n}
      data-intro-state={state}
      className={`grid grid-cols-[88px_minmax(0,1fr)] overflow-hidden rounded-[12px] border border-solid bg-[color:var(--bg)] md:flex md:flex-col ${
        next ? "border-[color:var(--accent)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent)_35%,transparent)]" : "border-[color:var(--border)]"
      }`}
    >
      <p className={`col-span-full m-0 flex min-h-[40px] items-center gap-[9px] border-0 border-b-[1px] border-solid px-[12px] ${BAND[state]}`}>
        <span aria-hidden className={`flex h-[22px] w-[22px] flex-none items-center justify-center rounded-full border border-solid font-mono text-[11px] ${RING_NUMBER[state]}`}>
          {state === "done" ? (
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 8.5l3.2 3L13 4.5" />
            </svg>
          ) : n}
        </span>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[color:var(--fg-muted)]">{copy.stepLabel(n)}</span>
        <span className={`ml-auto rounded-full border border-solid px-[8px] py-[2px] font-mono text-[9.5px] uppercase tracking-[0.12em] ${tag.className}`}>{tag.label}</span>
      </p>
      <div aria-hidden className="flex min-h-full items-center justify-center overflow-hidden border-0 border-r-[1px] border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] md:h-[120px] md:min-h-0 md:border-r-0 md:border-b-[1px]">
        {picture}
      </div>
      <div className="flex flex-col gap-[4px] p-[10px_12px_2px] md:p-[12px_14px_4px]">
        <b className="text-[15px] font-semibold leading-[1.3] text-[color:var(--fg)]">{s.title}</b>
        <p className="m-0 text-[13.5px] leading-[1.5] text-[color:var(--fg-muted)]">{s.line}</p>
      </div>
      <p className="col-span-full m-0 mt-auto flex min-h-[44px] items-center justify-end border-0 border-t border-solid border-[color:var(--border)] px-[12px] font-mono text-[11px] md:px-[14px]">
        {press}
      </p>
    </li>
  );
}

function Press({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mr-[12px] flex min-h-[44px] items-center whitespace-nowrap bg-transparent border-0 px-[12px] font-mono text-[11px] text-[color:var(--accent-text)] cursor-pointer md:-mr-[14px] md:px-[14px]"
    >
      {label}
    </button>
  );
}

const CARD_SHADOW = "shadow-[0_4px_12px_rgba(0,0,0,.5)]";

function Card({ src, className, style }: { src: string | null; className: string; style?: React.CSSProperties }) {
  return src ? (
    <FadingImg src={src} alt="" className={`${className} ${CARD_SHADOW} object-cover`} style={style} />
  ) : (
    <span className={`${className} ${CARD_SHADOW} block bg-[color:var(--elevated)]`} style={style} />
  );
}

/** Step 1: the commander over two of the deck's cards. */
function Fan({ art }: { art: TuningIntroArt["fan"] }) {
  const img = "absolute h-[62px] w-[44px] rounded-[5px] md:h-[92px] md:w-[66px]";
  return (
    <div className="relative h-[84px] w-[80px] md:h-[100px] md:w-[150px]">
      <Card src={art.left} className={`${img} bottom-[6px] left-0 md:bottom-[-28px] md:left-[6px]`} style={{ transform: "rotate(-12deg)" }} />
      <Card src={art.right} className={`${img} bottom-[6px] left-[28px] md:bottom-[-28px] md:left-[76px]`} style={{ transform: "rotate(12deg)" }} />
      <Card src={art.commander} className={`${img} bottom-[2px] left-[14px] z-[1] md:bottom-[-20px] md:left-[42px]`} />
    </div>
  );
}

/** Step 2: an example game row, its marks and its note. */
function GameRow() {
  const e = copy.example;
  return (
    <div className="flex w-[80px] flex-col items-center gap-[6px] px-[6px] text-center md:w-auto md:px-0">
      <p className="m-0 flex flex-col items-center justify-center gap-[4px] font-mono text-[10px] font-medium text-[color:var(--fg-body)] md:flex-row md:gap-[6px]">
        <span className="text-[color:var(--success)]">{e.result}</span>
        <span className="hidden md:inline">{e.meta}</span>
      </p>
      <p className="m-0 flex flex-col items-center justify-center gap-[4px] md:flex-row md:gap-[6px]">
        <Mark dot="var(--success)" label={e.worked} />
        <Mark dot="var(--warning)" label={e.missed} />
      </p>
      <p className="m-0 hidden text-[11.5px] italic text-[color:var(--fg-muted)] md:block">{e.note}</p>
    </div>
  );
}

function Mark({ dot, label }: { dot: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-[4px] rounded-full bg-[color:var(--elevated)] px-[7px] py-[2px] font-mono text-[9.5px] font-medium text-[color:var(--fg-body)]">
      <i className="inline-block h-[6px] w-[6px] rounded-full" style={{ background: dot }} />
      {label}
    </span>
  );
}

/** Step 3: the deck's own ring, the shipped component at the card's size. */
function Ring({ rows, focus }: { rows: readonly RingRow[]; focus: StrategyKey | null }) {
  return (
    <>
      <div className="relative h-[70px] w-[70px] md:hidden">
        <div className="absolute left-0 top-0 origin-top-left scale-[.3]"><StrategyRing size={RING.desktop} rows={rows} focus={focus} /></div>
      </div>
      <div className="relative hidden h-[106px] w-[106px] md:block">
        <div className="absolute left-0 top-0 origin-top-left scale-[.46]"><StrategyRing size={RING.desktop} rows={rows} focus={focus} /></div>
      </div>
    </>
  );
}

/** Step 4: a card of the deck, faded, then the card a run would bring in. */
function Pair({ art }: { art: TuningIntroArt["pair"] }) {
  const img = "h-[45px] w-[32px] rounded-[4px] md:h-[72px] md:w-[52px]";
  return (
    <div className="flex items-center gap-[3px] md:gap-[10px]">
      <Card src={art.out} className={`${img} opacity-[.45] grayscale-[.6]`} />
      <span className="font-mono text-[10px] text-[color:var(--accent-text)] md:text-[14px]">{copy.pairArrow}</span>
      <Card src={art.in} className={img} />
    </div>
  );
}

function Folded({ facts, steps, onOpen }: { facts: IntroFacts; steps: ReturnType<typeof introSteps>; onOpen: () => void }) {
  // Only the optional step left names it, so the line never says all four are done while one is not.
  const at = steps.next ?? (steps.done < 4 ? 1 : null);
  return (
    <button
      type="button"
      aria-expanded={false}
      aria-label={copy.foldedAria}
      onClick={onOpen}
      data-tuning-intro="folded"
      className={`${PANEL} flex w-full min-h-[44px] items-center gap-[12px] p-[10px_14px] text-left cursor-pointer md:p-[10px_18px]`}
    >
      <span aria-hidden className="flex h-[24px] w-[24px] flex-none items-center justify-center rounded-full border border-solid border-[color:var(--accent)] font-mono text-[12px] text-[color:var(--accent-text)]">
        ?
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[2px] md:flex-row md:items-baseline md:gap-[12px]">
        <b className="text-[15px] font-semibold text-[color:var(--fg)]">{copy.folded}</b>
        <small className="font-mono text-[11.5px] text-[color:var(--fg-muted)]">
          {at === null ? (
            <>{copy.foldedAllDone} · <em className="not-italic text-[color:var(--accent-text)]">{copy.foldedAllDoneTail}</em></>
          ) : (
            <>
              {copy.foldedStep(at + 1)} <em className="not-italic text-[color:var(--accent-text)]">{copy.foldedSteps[at]}</em>
              {facts.games === 0 && at > 1 ? <> · {copy.foldedNoGames}</> : null}
            </>
          )}
        </small>
      </span>
      <span aria-hidden className="flex flex-none gap-[4px]">
        {steps.states.map((s, i) => (
          <i key={i} className={`block h-[7px] w-[7px] rounded-full ${s === "done" ? "bg-[color:var(--success)]" : s === "next" ? "bg-[color:var(--accent)]" : "border border-solid border-[color:var(--border-dashed)] bg-transparent"}`} />
        ))}
      </span>
      <span aria-hidden className="flex-none text-[16px] text-[color:var(--fg-muted)]">›</span>
    </button>
  );
}
