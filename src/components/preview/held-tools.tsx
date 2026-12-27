"use client";
// The writing tools while they run and when they fail, on the admin's preview screens. No run is started: each is handed the state
// it draws, and nothing here asks the server for one.

import type { GuidedState } from "../../lib/guided/store";
import type { ReadyCard } from "../../lib/guided/ready-v2";
import { parseChooseParams } from "../../lib/intake/params";
import type { TheReadState } from "../../lib/intake/run-store";
import type { Standing } from "../../lib/intake/standing";
import { creditsCopy } from "../../lib/copy/credits";
import { howDeckWinsCopy } from "../../lib/copy/how-deck-wins";
import { preconUpgradeCopy } from "../../lib/copy/precon-upgrade";
import { strategyName } from "../../lib/copy/strategy-focus";
import { SAMPLE_CARDS, type SampleCard } from "../../lib/preview/sample-cards";
import { SAMPLE_NOTE, SAMPLE_PLAN } from "../../lib/preview/sample-wins";
import type { StateOf } from "../../lib/preview/screens";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { AnalysisBanner } from "../decks/analysis-banner";
import { AnalysisEmpty } from "../decks/analysis-empty";
import { BuildChoice } from "../decks/build-choice";
import { CutsFailedView } from "../decks/cuts-view";
import { RefusedLine } from "../decks/guided/guided-run-line";
import { GuidedRunPage } from "../decks/guided/guided-run-view";
import { HowDeckWins } from "../decks/how-deck-wins";
import { IntroStep } from "../decks/precons/upgrade/intro-step";
import { FailedView, WaitView } from "../decks/precons/upgrade/wait-view";
import { FillFailedRow } from "../decks/todo-card";
import { Failure, failureCopy } from "../decks/tuning-panel";
import { NarrowNote } from "../intake/narrow-note";
import { ReadPanel, ReadScope } from "../intake/read-panel";
import { SearchFailed } from "../intake/search-failed";
import { CreditsText } from "../ui/credits-text";

const nothing = () => {};
const noCard = async () => null;
const DECK = "Zimone";
const LANDS = strategyName("landfall");

const run = (nowMs: number, over: Partial<GuidedState>): GuidedState => ({
  id: "preview", kind: "draft", draftApplied: null, readySeenAt: null, state: "running", strategyKey: "landfall", strategyLabel: LANDS,
  createdAt: new Date(nowMs - 20_000), pairs: [], buyTotalCents: null, bracketBefore: null, bracketAfter: null, bracketTarget: 3, poolMode: "cap",
  budgetCents: null, kept: [], direction: null, errorClass: null, commanderName: DECK, ...over,
});
const ready = (name: SampleCard, reason: string | null, more: Partial<ReadyCard> = {}): ReadyCard => ({ oracleId: name, name, imageUri: SAMPLE_CARDS[name], reason, kept: false, buy: false, price: null, ...more });
const RESULT: Partial<GuidedState> = {
  state: "done",
  themes: [{ label: LANDS, key: "landfall" }, { label: "Manifest", key: null }],
  toBuy: { copies: 6, cents: 2140, pricedCopies: 6 },
  facts: {
    lands: { count: 38, avg: 3.1, reveals: 0, basics: 22 }, gameChangers: [], gcMax: 3, combos: false, spares: 41, winCons: ["Avenger of Zendikar"], wordsHeld: ["More lands"],
    criticSwaps: 3, notes: ["Zimone rewards the second land each turn, so extra land drops come first."],
  },
  roles: [
    { role: "wincon", cards: [ready("Avenger of Zendikar", "Every land after it grows a board that ends the game.")] },
    { role: "payoff", cards: [ready("Tireless Provisioner", "Turns each land into mana or life.")] },
    { role: "ramp", cards: [ready("Cultivate", null), ready("Growth Spiral", null, { buy: true })] },
    { role: "lands", cards: [ready("Forest", null, { quantity: 12 }), ready("Island", null, { quantity: 10 })] },
  ],
};
const GUIDED: Record<Exclude<StateOf<"guidedBuild">, "refused" | "shortDays" | "shortKinds">, Partial<GuidedState>> = {
  starting: { stage: "pool" },
  reading: { stage: "reading", stageFacts: { candidates: 1240, spare: 310 } },
  drafting: { stage: "drafting", stageFacts: { candidates: 1240, spare: 310, themes: [LANDS, "Manifest"] } },
  checking: { stage: "checking", stageFacts: { candidates: 1240, spare: 310, themes: [LANDS, "Manifest"], cards: 61 } },
  slow: { stage: "drafting", stageFacts: { candidates: 1240, spare: 310, themes: [LANDS, "Manifest"] } },
  lostTouch: { stage: "drafting", stageFacts: { candidates: 1240, spare: 310, themes: [LANDS, "Manifest"] } },
  ready: RESULT,
  missedBracket: { ...RESULT, facts: { ...RESULT.facts!, reach: { target: 3, reached: false, heldBy: "cap", plays: 2 } } },
  failed: { state: "failed" },
};

export function HeldGuided({ state, nowMs }: { state: StateOf<"guidedBuild">; nowMs: number }) {
  if (state === "refused") return <RefusedLine />;
  if (state === "shortDays" || state === "shortKinds") {
    const why = state === "shortDays" ? { have: 1, hold: "wait" as const, refillAt: new Date(nowMs + 4 * 24 * 60 * 60 * 1000) } : { have: 3, hold: "split" as const, most: 2 };
    return <Tab><BuildChoice commander={DECK} commanderHref={null} picks={[]} value="free" onChange={nothing} guided={{ state: "short", payments: true, welcomeLeft: 0, v2: true, weekly: true, ...why }} /></Tab>;
  }
  const shown = run(nowMs, { ...GUIDED[state], ...(state === "slow" ? { createdAt: new Date(nowMs - 200_000) } : {}) });
  return (
    <CardDetailProvider fetchCard={noCard}>
      <GuidedRunPage deckId="preview" deckName={DECK} g={{ run: shown, starting: false, refused: false, retry: nothing, lost: state === "lostTouch" }} onOpenDeck={nothing} />
    </CardDetailProvider>
  );
}

/** The run's stored reason for each failure Suggested changes words. */
const WHY: Record<StateOf<"suggestedChanges">, string | null> = {
  unavailable: "upstream_busy", tooLong: "timeout", badAnswer: "malformed", nothingHeld: "ungrounded", allLocked: "locked_only", interrupted: null,
};
const Tab = ({ children }: { children: React.ReactNode }) => <div className="mx-auto w-full max-w-[900px] px-[16px] py-[20px] md:px-[34px]">{children}</div>;

export const HeldSuggested = ({ state }: { state: StateOf<"suggestedChanges"> }) => <Tab><Failure failure={failureCopy(WHY[state])} /></Tab>;

const WINS_ART = new Map(Object.entries(SAMPLE_CARDS).map(([name, imageUri]) => [name, { name, imageUri }]));
const WINS_SAYS = { stale: howDeckWinsCopy.reanalyze.said, failed: howDeckWinsCopy.reanalyzeFailed };
const wins = (over: Partial<Parameters<typeof HowDeckWins>[0]> = {}) => (
  <CardDetailProvider fetchCard={noCard}><HowDeckWins plan={SAMPLE_PLAN} art={WINS_ART} note={null} onSave={async () => ({ ok: true })} {...over} /></CardDetailProvider>
);

export function HeldDeckTools({ state }: { state: StateOf<"deckTools"> }) {
  switch (state) {
    case "cutsFailed": return <Tab><CutsFailedView /></Tab>;
    case "fillFailed": return <Tab><FillFailedRow deckId="preview" next /></Tab>;
    case "analysisFailed": return <Tab><AnalysisEmpty phase="failed" onRequest={nothing} /></Tab>;
    case "analysisAgainFailed": return <Tab><AnalysisBanner mode="failed" busy={false} blocked={null} onRequest={nothing} /></Tab>;
    case "analysisOld": return <Tab><AnalysisBanner mode="stale" busy={false} blocked={null} onRequest={nothing} /></Tab>;
    case "winsAsk": return <Tab><AnalysisEmpty phase="idle" onRequest={nothing} description={null} asksWin={{ guided: null }} /></Tab>;
    case "winsPlan": return <Tab>{wins()}</Tab>;
    case "winsGuided": return <Tab>{wins({ themes: [LANDS, "Manifest"] })}</Tab>;
    case "winsNote": return <Tab>{wins({ opensOnNote: true })}</Tab>;
    case "winsSaved": return <Tab>{wins({ note: SAMPLE_NOTE })}</Tab>;
    case "winsAgain": return <Tab><AnalysisBanner mode="stale" busy={false} blocked={null} onRequest={nothing} says={WINS_SAYS} /></Tab>;
    case "winsAgainCleared": return <Tab><AnalysisBanner mode="stale" busy={false} blocked={null} onRequest={nothing} says={{ ...WINS_SAYS, stale: howDeckWinsCopy.reanalyze.cleared }} /></Tab>;
    case "winsAgainPlan": return <Tab><AnalysisBanner mode="stale" busy={false} blocked={null} onRequest={nothing} says={{ ...WINS_SAYS, stale: howDeckWinsCopy.reanalyze.unplanned }} /></Tab>;
    case "winsAgainFailed": return <Tab><AnalysisBanner mode="failed" busy={false} blocked={null} onRequest={nothing} says={WINS_SAYS} /></Tab>;
  }
}

export function HeldPreconUpgrade({ state, nowMs }: { state: StateOf<"preconUpgrade">; nowMs: number }) {
  if (state === "short") return <Tab><IntroStep short={{ payments: true, weekly: true }} /></Tab>;
  if (state === "shortPress") return <Tab><p className="m-0 font-mono text-[11px] text-[color:var(--fg-muted)]"><CreditsText text={creditsCopy.withMore(preconUpgradeCopy.strategy.shortWeekly, true)} /></p></Tab>;
  const picks = { lead: "Zimone, Mystery Unraveler", bracket: "3 · Clash", strategy: LANDS };
  return <Tab>{state === "waiting" ? <WaitView {...picks} startedAt={nowMs - 20_000} /> : <FailedView {...picks} />}</Tab>;
}

const CHANGE = "/commanders/choose";
const asked = parseChooseParams(new URLSearchParams("w=lands and big creatures&c=GU"));
const FOUND = { picks: [], pool: 412, weighed: 40 };
const SERVED: Record<Exclude<StateOf<"helpMeChoose">, "searchFailed" | "fewFit" | "noneFit">, TheReadState> = {
  anotherRunning: { kind: "none" },
  reading: { kind: "pending", phase: "shortlist" },
  weighing: { kind: "pending", phase: "judge" },
  read: { kind: "done", result: FOUND },
  nothingFits: { kind: "nothing", result: FOUND },
  failed: { kind: "failed" },
  stopped: { kind: "stopped" },
};
const narrow = (label: string, reason: string | null, count: string) => ({ label, reason, count, params: asked });

export function HeldChoose({ state, nowMs }: { state: StateOf<"helpMeChoose">; nowMs: number }) {
  if (state === "searchFailed") return <Tab><SearchFailed changeHref={CHANGE} /></Tab>;
  if (state === "fewFit" || state === "noneFit") {
    return <Tab><NarrowNote count={state === "fewFit" ? 2 : 0} changeHref={CHANGE} options={[narrow("Any colors", null, "38"), narrow("Any theme", null, "14")]} /></Tab>;
  }
  const served = SERVED[state];
  const standing: Standing = { used: 0, limit: 1, nextAt: null, reopensAt: null, ownerShare: false, now: new Date(nowMs).toISOString() };
  // No id: the panel then never asks the server where a read stands.
  return <Tab><ReadScope initial={null}><ReadPanel readId={null} served={served} standing={standing} params={asked} changeHref={CHANGE} busy={state === "anotherRunning"} hasDecks={state === "read" ? false : null} /></ReadScope></Tab>;
}
