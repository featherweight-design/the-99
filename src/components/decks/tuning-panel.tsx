"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { focusName } from "@/lib/copy/strategy-focus";
import { parseFocus } from "@/lib/strategy/focus";
import { focusKeys, type Focus } from "@/lib/strategy/focus-pick";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useAiSweepRef } from "../ui/use-ai-sweep";
import { CopyLines } from "../copy-lines";
import { lockedCardsCopy } from "../../lib/copy/locked-cards";

import {
  applySuggestion,
  dismissSuggestion,
  readTuningPanel,
  restoreSuggestion,
  runTuning,
  saveDeckLimits,
  undoSuggestion,
  type SameRequest,
  type V2RunOpts,
} from "../../app/decks/tuning-actions";
import { creditsCopy } from "../../lib/copy/credits";
import { numberWord } from "../../lib/copy/deck-analysis";
import { deckDescriptionCopy } from "../../lib/copy/deck-description";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { countCharacters } from "../../lib/text/count-characters";
import { axisCopy } from "../../lib/copy/game-log";
import { formatCents } from "../../lib/decks/price";
import { isPriorResult, isPriorRun, okKeyOf, setVisitValue, visitBaseline, visitValue, type ToolBaseline } from "../../lib/decks/visit";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import type { Bracket } from "../../lib/profile/types";
import { gateReason } from "../../lib/tuning/gate";
import { isLine, type PairItem, type TuningState } from "../../lib/tuning/state";
import type { RefusalDetail } from "../../lib/tuning/validate";
import type { PrintedInSet } from "../../lib/sets/printed-in";
import { AWAIT_RUN_POLL_MS, awaitRunSettled } from "./await-run";
import {
  applySuggestionSet, pickSuggestion, readPullSourceFigures, readSuggestionSetBracket, undoSuggestionSet,
} from "../../app/decks/tuning-v2-actions";
import { SteadyLabel } from "../ui/steady-label";
import { landOnRun } from "./reveal-tab";
import { SuggestedChangesRun, type RunFigures, type SuggestionSetActions } from "./suggested-changes-run";
import { AnalysisBanner } from "./analysis-banner";
import { FanShuffle } from "./fan-shuffle";
import { ManifestRows, type ManifestRow } from "./manifest-rows";
import { useOpenHistory, useOpenLanding, useOpenRun, useReviewRun } from "./review-run";
import { IntakeWaiting, RunWaiting } from "./suggested-waiting";
import { useDeckMaybe } from "./deck-maybe-handle";
import { clampCount, DriftLine, IntakeFocusLine, type FocusCopies, IntakeReads, SameRequestConfirm, SuggestedChangesIntake } from "./suggested-changes-intake";
import { TowardLine } from "./suggested-changes-toward";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import { localDay } from "../../lib/copy/credits";
import { splitToward, type Toward } from "../../lib/commander-strategies/toward";
import { appendSentence, bracketCard, noticedChips, pickIndex, type BracketPick, type NoticedFacts } from "../../lib/tuning/v2/intake";
import { useVerdictOverrides, VerdictOverridesProvider } from "./use-optimistic-verdict";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import { historyDay } from "./tuning-history";
import { suggestedTier } from "../../lib/tuning/history";
import { RUN_UNITS, unitsFor } from "../../lib/tuning/v2/charge";
import { FULL_COUNT, MAX_COUNT } from "../../lib/tuning/v2/count";
import { MutationError } from "../ui/mutation-error";
import { SuggestionCard, type CardActions } from "./suggestion-card";
import { SuggestionLists } from "./suggestion-lists";
import { TuningLimitsBox } from "./tuning-limits-box";
import { TuningNotesField } from "./tuning-notes-field";
import { plainText } from "../../lib/decks/notes-body";
import { NOTES_TAGS_MAX } from "../../lib/tuning/limits";
import { CardTagList } from "../cards/card-tag-picker";
import { searchDescriptionCards } from "../cards/description-tag-search";
import { TagHelpRow } from "../cards/tag-help-row";
import { TaggedBox } from "../cards/tagged-box";
import { useAutoGrow } from "../../lib/ui/use-auto-grow";
import { useTaggedField } from "../cards/use-tagged-field";
import { CreditsText } from "../ui/credits-text";
import { freeCount, runFunding } from "../../lib/model/allowance-rule";
import { runHold } from "../../lib/tuning/v2/hold";
import { HoldMore, SuggestedHold, useHubHold } from "./suggested-hold";
import { creditAgain, creditFirst, creditSpent, creditTwo } from "../../lib/model/credit-line";
import { CardSet } from "../cards/card-detail-context";
import { ArrivalOrder } from "../ui/arrival-queue";
import { BUSY_HOST, held, waiting } from "../ui/pending-mark";
import { captureEngagement } from "../../lib/analytics/posthog";

/**
 * Suggested changes (placement addendum v2): a tool in the Tuning tab's hub (tool discovery B2), mounted only
 * over a reading. It reads its own state on mount, as the tab's first open reads a stored
 * analysis, and never spends a credit without a press.
 *
 * Its states, off `TuningState` and what the reader just pressed:
 *  - never run: with marked games (C1), with no games (D1, E3), with games and no marks (E5);
 *  - reading: the manifest ticking on a pure client-side stagger (H35, PR 3 — not on each read
 *    landing, which it did through PR 2), the fan shuffling (C2; its Stop was removed
 *    2026-10-12: the server finishes every run, so a read always runs to its end);
 *  - results, five or fewer (A1, A2, D2); part answered (C3); all answered (C4);
 *  - retired by a commit (C5): the set is cleared and the gate reopens;
 *  - nothing changed (state 5): drawn when a press finds the gate `unchanged`, with Suggest
 *    again anyway;
 *  - the five failures (6a-6e), and credits spent (C6, E4), which disables the primary and keeps
 *    the body; the owner's share disables it the same way, with its own note.
 * The action row is one band across every state, so the panel does not jump as it changes.
 *
 * The server actions are injectable, so every state is testable without a request.
 */
export type TuningDeps = {
  /** `runId`: a past run History reopened (re-review), read in place of the newest. */
  read: (deckId: string, runId?: string | null) => Promise<TuningState | null>;
  /** v10's press, or (Suggested changes v2 on) a v2 press, which may answer `SameRequest` instead of starting a run. */
  run: {
    (deckId: string, opts: V2RunOpts): Promise<DeckMutationResult | SameRequest>;
    (deckId: string, opts?: { anyway?: boolean; runId?: string; notes?: string }): Promise<DeckMutationResult>;
  };
  card: CardActions;
  /** Suggested changes v2's set apply, undo and pick (UI PR 6). Absent: the server's. */
  v2?: SuggestionSetActions;
};

/**
 * Suggested changes v2 (plan 2026-10-27, UI PR 5), present whenever the deck page draws the panel (its switch,
 * `SUGGESTED_CHANGES_V2_ENABLED`, retired 2026-12-21). Absent, the panel is v10 exactly as shipped.
 */
export type TuningV2 = {
  /** The deck's count on the tool's 99 scale (99 with one commander or two, `built + 99 − bodySize`), for the lines that
   *  say "The deck is at 98 now". */
  at: number;
  /** How far the deck is from its body size: over is positive, under negative, 0 at size. */
  over: number;
  /** What the "What we noticed" chips are read from. */
  noticed: NoticedFacts;
  /** The deck has an overview the run reads (the shown synopsis carries a strategy, Key cards or a plan, as
   *  `readTuningContext` reads it): the foot's first part. */
  hasOverview?: boolean;
  /** The deck's words are a tagline its written plan stands in for, so a run does not read them (`wordsWithPlan`). */
  taglineUnread?: boolean;
  /** The drift line's link under 99: Your deck, with Top off open. */
  onTopOff?: () => void;
  /** The drift line's link over 99: Proposed cuts. */
  onProposedCuts?: () => void;
  /** A chip to apply on arrival (new cards for your decks C2: Consider's `Ask Suggested changes about these`): its
   *  sentence joins the request as a tap would, and the intake opens over a stored run. `nonce` makes a second press
   *  count; the panel reports it through `onApplied` so the owner can drop it and a remount never applies it again. */
  apply?: { chipId: string; nonce: number } | null;
  onApplied?: (nonce: number) => void;
  /** Refine strategy's See the swaps: the form opens aimed at this strategy, over a stored run too, once per nonce. */
  toward?: { strategy: Toward; nonce: number } | null;
  onToward?: (nonce: number) => void;
  /** Back to Refine strategy, to aim at another. */
  onChangeToward?: () => void;
  /** The deck's list as it stands, its commanders included: what an aimed run finds missing. */
  inDeck?: ReadonlySet<string>;
  /** Its commanders' ids. */
  leads?: readonly string[];
};

/** The count a fresh intake opens on (Intake board A). */
/** A 1-credit run, so nobody spends 2 without choosing to. */
export const V2_DEFAULT_COUNT = 3;

/** The intake's draft, kept in the deck VISIT's `sc-intake` slot (review rounds 3 and 4): the drift links (Top off on
 *  Your deck, Proposed cuts in place) unmount the panel, and the player's request, count and bracket choice must be there
 *  when they come back to 99 (STATES: a drift never loses the request), while leaving the deck starts the next visit
 *  fresh. Never persisted. */
type IntakeDraft = { count: number; request: string; bracketPick: BracketPick; toward: Toward | null; /** Its run was made: the next form opened from another tool starts empty. */ sent?: boolean };

function isSameRequest(r: DeckMutationResult | SameRequest): r is SameRequest {
  return !r.ok && "confirm" in r && r.confirm === "same_request";
}

const v2Copy = suggestedChangesV2Copy;

const SERVER: TuningDeps = {
  read: readTuningPanel,
  run: runTuning,
  card: { apply: applySuggestion, undo: undoSuggestion, reject: dismissSuggestion, restore: restoreSuggestion },
  v2: {
    apply: applySuggestionSet, undo: undoSuggestionSet, pick: pickSuggestion, setBracket: readSuggestionSetBracket,
    sourceFigures: readPullSourceFigures,
  },
};

/** What the page already knows about the evidence, for the copy and the unchecked manifest. */
export type TuningFacts = {
  gameCount: number;
  noteCount: number;
  /** The strongest axis marked against the deck, and in how many games. Null with no marks. */
  fix: { key: string; hurt: number } | null;
  marked: number;
  cards: number;
  intent: string | null;
  /** "Kept for this deck" (H35, PR 2). Null/empty/false until the player sets them. */
  limits: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };
  /** The deck's strategy focus, held by the shell (`useStrategyFocus`); absent or null with none. */
  focus?: Focus | null;
  /** Moves each time the shell's focus write settles (`useHeldPick`'s `revision`), even onto the value it already
   *  held; the panel re-reads its gate on it. Absent, the panel follows `focus` alone. */
  focusRevision?: number;
  /** Each picked strategy with how many cards the deck holds of it, for the intake's FOCUS line; absent draws no counts. */
  focusCopies?: readonly FocusCopies[];
  /** The bracket the player declared for the deck (`useDeclaration`); absent or null with none. */
  declared?: Bracket | null;
};

/** The checklist's own vocabulary (H35, PR 3) — a row the panel already knows how to draw,
 *  never a real per-step database read. `notes` here is the game log's notes row, unchanged
 *  since before this PR; `playerNotes` is the new Additional notes row, named differently so
 *  the two are never confused in a switch. */
export type ManifestStep = "games" | "notes" | "decklist" | "description" | "limits" | "playerNotes" | "focus" | "collection";

const copy = deckTuningCopy.panel;
const manifest = deckTuningCopy.manifest;
const descriptionManifest = deckDescriptionCopy.manifest;
/** How often a run begun elsewhere (another tab, a reload mid-run) is re-read until it settles. */
const WATCH_MS = 3000;
/** The checklist's own pacing (H35, PR 3): presentational, never a real read landing. STATES
 *  §3 state 5 — "~350ms apart from 350ms". */
const STAGGER_MS = 350;
/** Past this, the writing row grows its own mono line (STATES §3 state 7). */
const LONG_WAIT_MS = 20_000;

type LimitField = "capDollars" | "sets" | "ownedOnly" | "otherDecks";

/** A limit field's value in one comparable form, as the page's facts spell it. */
function limitWire(key: LimitField, patch: { capDollars?: number | null; sets?: readonly string[]; ownedOnly?: boolean; otherDecks?: boolean }): string {
  if (key === "sets") return (patch.sets ?? []).map((code) => code.toLowerCase()).join(",");
  return String(patch[key]);
}

export function TuningPanel({
  deckId,
  permits,
  facts,
  onLogGame,
  printedInSets = [],
  deps = SERVER,
  onSettled,
  onSaveDescription,
  freshEachVisit = false,
  v2 = null,
  runFigures,
  listKey,
}: {
  deckId: string;
  permits: readonly Bracket[];
  facts: TuningFacts;
  onLogGame: () => void;
  /** Every set that printed a commander, newest first — "Kept for this deck"'s Set picker
   *  (H35, PR 2), the same list help-me-choose's intake form reads. */
  printedInSets?: readonly PrintedInSet[];
  deps?: TuningDeps;
  /** The first read has answered or failed: the tab's opening holds its loader until it has, so
   *  Suggested changes and its credit line never arrive after the rest of the tab. */
  onSettled?: () => void;
  /** The absent description row's own "Describing in place" editor (STATES §3 state 2, H35
   *  PR 3 review fix): `AnalysisEmpty`'s empty-state field cannot be reached from here — the two
   *  are mutually exclusive mounts (this panel only exists once a reading has happened). The
   *  same save `builder-shell.tsx` already wires to `AnalysisPanel`'s empty-state field. */
  onSaveDescription?: (value: string) => Promise<DeckMutationResult>;
  /** Hide a prior visit's set and open on the offer (`lib/decks/visit.ts`). Only inside the Tuning
   *  hub, where History keeps the prior reachable; on its own the tool shows its stored set. */
  freshEachVisit?: boolean;
  /** Suggested changes v2's intake in place of Additional notes, and its press (`TuningV2`). Null: v10 as shipped. */
  v2?: TuningV2 | null;
  /** What a v2 run's group heads read off the deck: its count per type group (`n in the deck`) and each role's have and
   *  target. A read, passed whatever the reader's switch says: a stored v2 run drawn read-only with the switch off
   *  carries the same heads as with it on. Absent: the run view falls back to `v2.noticed.roles` and no type counts. */
  runFigures?: RunFigures;
  /** The deck's list, as a string that changes with any card in or out (`SuggestedChangesRun`'s own `listKey`). */
  listKey?: string;
}) {
  const [state, setState] = useState<TuningState | null>(null);
  // The rows' flips, so the tally and the answered layout read each answer the moment its row does.
  const overrides = useVerdictOverrides();
  // A past run History reopened here: its lines are read in place of the newest run's, each still
  // re-checked by Apply. This panel's own Suggest changes leaves it, at once (`leftReview`).
  const review = useReviewRun("suggested");
  const reviewRunId = review?.runId ?? null;
  const leftReview = useRef(false);
  // The reopened run's read failed: said here, under the hub's note, rather than an empty panel.
  const [reviewFailed, setReviewFailed] = useState(false);
  // The newest read failed or found no deck: the waiting shapes go, if nothing is drawn yet.
  const [readFailed, setReadFailed] = useState(false);
  // What was already stored when this visit to the deck began (`lib/decks/visit`, Hugh
  // 2026-10-11): a set from a prior visit is not drawn, and lives only in History. Recorded by the
  // first read, so a run that finishes during the visit, or a remount within it, still shows.
  const [baseline, setBaseline] = useState<ToolBaseline | null>(null);
  // Mirrors `state`, written SYNCHRONOUSLY alongside every `setState` below, for code that must
  // read the LATEST value after an `await` inside an event handler, where the handler's own
  // `state` closure is frozen at the render that created it (`press`'s gate check, pre-open
  // review round 2). Not a `useEffect` mirror — an effect runs only after React commits a
  // render, and nothing here needs to wait for that.
  const stateRef = useRef<TuningState | null>(null);
  // Read through a ref, so a new callback from the shell never re-runs the first read.
  const settledRef = useRef(onSettled);
  useEffect(() => {
    settledRef.current = onSettled;
  }, [onSettled]);
  // Reading: the steps the stagger has ticked so far; null before a press (H35, PR 3 — a pure
  // client-side timer, never a real read landing).
  const [ticked, setTicked] = useState<ReadonlySet<ManifestStep> | null>(null);
  // Every read row has ticked and the model call has not yet settled (the writing row, active).
  const [writingActive, setWritingActive] = useState(false);
  // Past LONG_WAIT_MS with the model still out.
  const [longWait, setLongWait] = useState(false);
  const staggerTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const longWaitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // "Additional notes" (H35, PR 3): one note per press, never saved — held here and nowhere else.
  const [notes, setNotes] = useState("");
  // Kept in step with `notes` synchronously, never by an effect (review round 3): `press` awaits
  // the limits flush and a possible re-read before it reads this, and the field stays editable
  // the whole time, so a plain closure over `notes` would send whatever was typed when the press
  // STARTED rather than what is on screen when it finishes.
  const notesRef = useRef(notes);
  function changeNotes(next: string) {
    notesRef.current = next;
    setNotes(next);
  }
  // Suggested changes v2's intake (UI PR 5): the count, the request (never pre-filled) and the Bracket card's choice,
  // held here and mirrored into a ref synchronously, for the reason `notesRef` is: the press awaits the limits flush
  // before it reads them, and the intake stays editable the whole time. A drift off 99 keeps every one.
  const draft = visitValue<IntakeDraft>(deckId, "sc-intake");
  const [count, setCount] = useState(draft?.count ?? V2_DEFAULT_COUNT);
  const [request, setRequest] = useState(draft?.request ?? "");
  // The Bracket card's choice by identity, never by position: a new reading reorders the options, and "Down to 1" must
  // stay "Down to 1" (review round 1). Null is Keep, the default, whatever bracket the deck reads at.
  const [bracketPick, setBracketPick] = useState<BracketPick>(draft?.bracketPick ?? null);
  // The reading as of the latest render, for the press: it reads the card AFTER the limits flush, and a new analysis can
  // land during that wait (review round 2), so the closure's `permits` may be the one the press started from.
  const permitsRef = useRef(permits);
  useEffect(() => {
    permitsRef.current = permits;
  });
  // The strategy the run is aimed at: See the swaps' own on the first draw, so the plain form never flashes.
  const [toward, setToward] = useState<Toward | null>(v2?.toward?.strategy ?? draft?.toward ?? null);
  const intakeCard = bracketCard(permits, toward?.needs?.bracket ?? null);
  const intakeRef = useRef<IntakeDraft>(draft ?? { count: V2_DEFAULT_COUNT, request: "", bracketPick: null, toward: null });
  // Moves on every intake edit, so a "same request" answer to a press made before the edit is dropped (review round 1).
  const intakeRev = useRef(0);
  // The last press answered "Same request as your Oct 26 run" (G4): nothing was reserved, and the action row asks.
  // `units`: what the EARLIER run's own unit charged, so its reopen's tier.
  const [same, setSame] = useState<{ runId: string; at: string; refunded?: boolean; units: number; nothing?: boolean } | null>(null);
  // Suggested changes v2's results stand in for the intake until `New run` (UI PR 6); a press goes back to the results.
  const [newRun, setNewRun] = useState(false);
  // A run History opens (or leaves) is drawn, whatever an earlier `New run` left open.
  const [newRunReview, setNewRunReview] = useState(reviewRunId);
  if (newRunReview !== reviewRunId) {
    setNewRunReview(reviewRunId);
    setNewRun(false);
  }
  // The v2 run this visit watched being made, so its results can say the wait's last word once (Wait E).
  const [watchedLive, setWatchedLive] = useState<string | null>(null);
  // That run's results were announced, once, when it landed.
  const [finishSaid, setFinishSaid] = useState<string | null>(null);
  function changeIntake(next: Partial<IntakeDraft>) {
    intakeRef.current = { ...intakeRef.current, sent: false, ...next };
    setVisitValue(deckId, "sc-intake", intakeRef.current);
    intakeRev.current += 1;
    if (next.count !== undefined) setCount(next.count);
    if (next.request !== undefined) setRequest(next.request);
    if (next.bracketPick !== undefined) setBracketPick(next.bracketPick);
    if (next.toward !== undefined) setToward(next.toward);
    // The inputs moved, so the request is no longer the one the confirm named.
    setSame(null);
  }
  // A chip applied from elsewhere (C2): its sentence at the end of the request, once per nonce, the intake open. A chip
  // the facts no longer offer, or a sentence already there, still opens the intake and is reported done.
  // Over a stored run's results the box still holds that run's request: the press starts a fresh intake, as New run
  // does, so the run asks only what the press asked.
  // A stored v2 run's results stand in for the intake (`runView`'s rule: a set with its ask, and no New run yet).
  // Opened from another tool the panel has read nothing yet, so the draft itself says its request was sent.
  const overStoredRun = () => {
    const st = stateRef.current;
    return intakeRef.current.sent === true || (!newRun && !!st && st.items.length > 0 && (st.itemsAsk ?? null) !== null);
  };
  const applyNonce = v2?.apply?.nonce ?? null;
  useEffect(() => {
    if (applyNonce === null || !v2?.apply) return;
    const chip = noticedChips(v2.noticed).find((c) => c.id === v2.apply!.chipId);
    const now = overStoredRun() ? "" : intakeRef.current.request;
    // What is asked for here has to be looked for, which a run aimed at a strategy never does.
    if (now !== intakeRef.current.request || intakeRef.current.toward) changeIntake({ request: now, toward: null });
    const appended = chip ? appendSentence(now, chip.sentence, deckDescriptionCopy.notes.maxLength - countCharacters(plainText(now))) : null;
    if (appended) changeIntake({ request: appended.next });
    setNewRun(true);
    v2.onApplied?.(applyNonce);
    // Keyed on the nonce alone: the facts and callbacks move every render, and a nonce applies once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyNonce]);
  const towardNonce = v2?.toward?.nonce ?? null;
  useEffect(() => {
    if (towardNonce === null || !v2?.toward) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a press in another tool, handed over once
    changeIntake({ toward: v2.toward.strategy, ...(overStoredRun() ? { request: "" } : {}) });
    setNewRun(true);
    v2.onToward?.(towardNonce);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above: a nonce applies once
  }, [towardNonce]);
  // `New run` from the results (its head, or a short run's link): a fresh intake, the request box empty as always.
  function openNewRun() {
    changeIntake({ request: "", toward: null });
    setNewRun(true);
  }
  // History's reopen, for the confirm's `Open Oct 26’s run`. Null outside the Tuning hub.
  const openRun = useOpenRun();
  // History, for the intake foot's `Last run Oct 26 · History ›`. Null outside the Tuning hub.
  const openHistory = useOpenHistory();
  // The Tuning landing, for the FOCUS line's `Change ›` (the Strategy box is where the pick is made). Null outside the hub.
  const openLanding = useOpenLanding();
  const { held: hubHeld } = useHubHold();
  // The absent description row's own "Describing in place" editor (STATES §3 state 2).
  const [describing, setDescribing] = useState(false);
  const [descDraft, setDescDraft] = useState("");
  const [descSaving, setDescSaving] = useState(false);
  const [descRefused, setDescRefused] = useState<string | null>(null);
  const [unchangedShown, setUnchangedShown] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [announced, setAnnounced] = useState("");
  const maybeCount = useDeckMaybe()?.cards.length ?? 0;
  const [intent, setIntent] = useState(facts.intent);
  // The header's `edit` is the line's other door, and its save revalidates the page: a new line
  // from the page replaces the one held here, adjusted during render so the old one never paints.
  const [seenIntent, setSeenIntent] = useState(facts.intent);
  // "Describing in place"'s own save sets `intent` optimistically, ahead of the revalidated
  // `facts.intent` prop this panel does not control the timing of. Held here so the sync below
  // does not immediately revert that optimistic value back to the stale prop on the very next
  // render (review fix's own corollary) — cleared once the prop actually catches up, which
  // re-arms the sync for a LATER external change (the header pencil, say).
  const [savedIntent, setSavedIntent] = useState<string | null>(null);
  if (savedIntent !== null && facts.intent === savedIntent) setSavedIntent(null);
  if (savedIntent === null && seenIntent !== facts.intent) {
    setSeenIntent(facts.intent);
    setIntent(facts.intent);
  }
  const [capDollars, setCapDollars] = useState(facts.limits.capCents === null ? null : facts.limits.capCents / 100);
  const [limitSets, setLimitSets] = useState(facts.limits.sets);
  const [ownedOnly, setOwnedOnly] = useState(facts.limits.ownedOnly);
  const [otherDecks, setOtherDecks] = useState(facts.limits.otherDecks ?? false);
  const [limitsError, setLimitsError] = useState<string | null>(null);
  // "Kept for this deck" (H35, PR 2). Which fields carry an edit this panel has not yet seen
  // ACKNOWLEDGED by the server — not "does the current value differ from the last-seen prop",
  // which a deliberate REVERT defeats: flip owned-only on, let its save start, flip it back
  // before the response lands, and the revert's value happens to equal the old prop again, so
  // an equality check would wrongly call it unedited and let the first save's echo overwrite it
  // (pre-open review round 2). A field is dirty from the moment it is typed/picked until a send
  // that included it settles with no NEWER edit queued behind it.
  // State, not a ref: this is read during render (the sync-while-unedited check just below),
  // and a ref may not be read there.
  const [dirtyLimitFields, setDirtyLimitFields] = useState<ReadonlySet<LimitField>>(() => new Set());
  // Acknowledged saves waiting on the page's facts: the value sent, and the prop's value then.
  const [heldLimits, setHeldLimits] = useState<Partial<Record<LimitField, { sent: string; from: string; ours: readonly string[] }>>>({});
  // Every value this panel has sent per field since the field's hold began: the page echoing an
  // EARLIER one of ours (a revert queued behind a slower save) is not a change from elsewhere.
  const sentLimitValues = useRef<Record<LimitField, Set<string>>>({ capDollars: new Set(), sets: new Set(), ownedOnly: new Set(), otherDecks: new Set() });
  const propLimitRef = useRef<Record<LimitField, string> | null>(null);
  // Reconciled every render, not gated behind "did `facts.limits` change reference" — a field
  // whose dirty marker was SKIPPED while its prop changed never got a second look once that
  // marker later cleared, since by then the prop reference was already stale-equal to what
  // this block had last seen (pre-open review round 4, a previously-missed finding): a value
  // another tab saved in between stayed invisible until some UNRELATED prop change happened to
  // re-trigger a reference comparison. Checking the actual VALUE every render, guarded by its
  // own `!==`, needs no reference tracking and settles the moment dirty clears.
  const wantedCapDollars = facts.limits.capCents === null ? null : facts.limits.capCents / 100;
  // A field whose save the server acknowledged stays the reader's until the PAGE's facts move
  // (Hugh, 2026-10-12: "Cards to add" flipped back for a moment). The ack and this panel's own
  // re-read land before the revalidated `facts` prop does, so clearing the marker on the ack let
  // the stale prop redraw the old choice until the new one arrived. Released when the prop reads
  // the value saved, or moves to anything else (a later change from elsewhere wins).
  const propLimit: Record<LimitField, string> = {
    capDollars: String(wantedCapDollars),
    sets: facts.limits.sets.map((code) => code.toLowerCase()).join(","),
    ownedOnly: String(facts.limits.ownedOnly),
    otherDecks: String(facts.limits.otherDecks ?? false),
  };
  const caughtUp = (Object.keys(heldLimits) as LimitField[]).filter(
    (key) => {
      const held = heldLimits[key]!;
      return propLimit[key] === held.sent || (propLimit[key] !== held.from && !held.ours.includes(propLimit[key]));
    },
  );
  // A field the reader is no longer editing starts its next hold with no values of ours.
  useEffect(() => {
    (Object.keys(sentLimitValues.current) as LimitField[]).forEach((key) => {
      if (!dirtyLimitFields.has(key)) sentLimitValues.current[key].clear();
    });
  }, [dirtyLimitFields]);
  // The page's value as a send leaving now would read it: refreshed after every commit.
  useLayoutEffect(() => { propLimitRef.current = propLimit; });
  if (caughtUp.length > 0) {
    setHeldLimits((prev) => {
      const next = { ...prev };
      caughtUp.forEach((key) => delete next[key]);
      return next;
    });
    setDirtyLimitFields((prev) => {
      const next = new Set(prev);
      caughtUp.forEach((key) => next.delete(key));
      return next;
    });
  }
  if (!dirtyLimitFields.has("capDollars") && capDollars !== wantedCapDollars) setCapDollars(wantedCapDollars);
  if (!dirtyLimitFields.has("sets") && limitSets !== facts.limits.sets) setLimitSets(facts.limits.sets);
  if (!dirtyLimitFields.has("ownedOnly") && ownedOnly !== facts.limits.ownedOnly) setOwnedOnly(facts.limits.ownedOnly);
  if (!dirtyLimitFields.has("otherDecks") && otherDecks !== (facts.limits.otherDecks ?? false)) setOtherDecks(facts.limits.otherDecks ?? false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Each press takes a token, so a superseded press cannot land over what the reader did next.
  const token = useRef(0);
  // Leaving the panel ends this visit's press: its poll and its draws check the token, and a bump
  // here supersedes them, so nothing is read or drawn for a panel no longer on screen. The run
  // itself is the server's and finishes regardless.
  useEffect(() => () => { token.current += 1; }, []);
  // The id this panel gave the run its press started, until that press settles. The watch for a
  // pending run leaves this one's stagger to `pressRun`: the pending row a read turns up may be
  // another tab's.
  const ownRun = useRef<string | null>(null);
  // A SYNCHRONOUS re-entry guard over `press`'s whole body: `reading` (which the render uses to
  // disable the button) only goes true once `setTicked(new Set())` runs below, so a second click during
  // the flush-and-gate-check preamble would otherwise start a SECOND `press`, racing `token` and
  // `ownRun` against the first (pre-open review round 3). Holds the TOKEN the active press is
  // running under, or null; a press's own `finally` only clears it when it still names that
  // exact press (round 4).
  const preparingRun = useRef<number | null>(null);
  /** A v2 press is out: from the press until its run is drawn, asked about, refused, or dropped
   *  because its request was edited meanwhile. Its button says so. */
  const [sending, setSending] = useState(false);
  /** The v2 run this panel's press reserved, until the read that draws it lands. */
  const pressedRun = useRef<string | null>(null);

  // EVERY server call here can reject (a dropped connection, an unexpected database error), and a
  // rejection must never strand the panel: a failed re-read keeps what is on screen, and a failed
  // run or read leaves the reading state with the run's own refusal.
  // Only the newest read is drawn: two rows answered together each ask for one, and the older read
  // can land last holding a snapshot from before the newer answer committed. A superseded read
  // answers null, as a failed one does: every caller reads non-null as "this read landed".
  const asked = useRef(0);
  const reread = useCallback(async () => {
    const mine = ++asked.current;
    try {
      const next = await deps.read(deckId, leftReview.current ? null : reviewRunId);
      if (mine !== asked.current) return null;
      setState(next);
      stateRef.current = next;
      if (!next) setReadFailed(true);
      return next;
    } catch (e) {
      captureClientError("tuning.read", e);
      if (mine === asked.current) setReadFailed(true);
      return null;
    }
  }, [deps, deckId, reviewRunId]);
  // True when the re-read a successful limits save or a focus change just tried to force did NOT
  // land (an exception, or a resolved-null read) — `stateRef` then still holds the fingerprint from
  // BEFORE that input moved, which a gate check must not trust (pre-open review round 4, previously
  // missed): the input genuinely changed, but the "unchanged" verdict it was meant to retire is
  // still sitting in `stateRef`.
  const gateStaleRead = useRef(false);
  // Strategy focus: a pick or a clear is new input to the gate (handoff Call 2), so the panel re-reads it when the focus
  // the server holds moves. Not on mount, which reads already. As the limits save does, it retires
  // an "unchanged" reading on screen, and a refresh that does not land leaves `gateStaleRead` set so
  // the next press re-reads before judging the gate (review round 1).
  // Keyed on the revision as well as the value: an A, B, A run of picks settles back on A, and a read taken while
  // the writes were queued may hold B's gate (review round 3).
  const shownFocus = useRef({ key: facts.focus ?? null, revision: facts.focusRevision ?? 0 });
  useEffect(() => {
    const now = { key: facts.focus ?? null, revision: facts.focusRevision ?? 0 };
    if (now.key === shownFocus.current.key && now.revision === shownFocus.current.revision) return;
    shownFocus.current = now;
    // Stale from the moment the focus moves, not from when the read lands: a press made while this read is out must
    // re-read rather than judge the gate on the snapshot from before the focus changed (review round 2).
    gateStaleRead.current = true;
    void (async () => {
      gateStaleRead.current = (await reread()) === null;
      setUnchangedShown(false);
    })();
  }, [facts.focus, facts.focusRevision, reread]);

  // Debounced trailing-edge, PARTIAL and MERGED: typing the cap fires `saveLimits` on every
  // keystroke, so only the latest value within one pause reaches the server — and only the
  // FIELD that changed, never the other two, so one tab's cap edit can't carry another tab's
  // stale sets/owned-only back over whatever that tab has since saved (pre-open review round
  // 2). Two edits to DIFFERENT fields inside the same pause merge into one request; a save
  // already dispatched when a new edit lands is never raced — `limitsChain` serializes every
  // send, and the next one starts only once the last has settled.
  type LimitsPatch = { capDollars?: number | null; sets?: readonly string[]; ownedOnly?: boolean; otherDecks?: boolean };
  const saveLimitsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingLimits = useRef<LimitsPatch | null>(null);
  const limitsChain = useRef<Promise<unknown>>(Promise.resolve());
  const limitsInFlight = useRef(0);
  // Which field is in trouble right now — a send that answered `{ ok: false }` or threw, not
  // yet cleared by a LATER successful send covering that same field (pre-open review round 3).
  // Checking only the last chain link's own boolean missed an EARLIER failure a later,
  // different-field send's success had nothing to do with.
  const failedLimitFields = useRef<Set<LimitField>>(new Set());
  // The edit count per field, bumped on every local change and SNAPSHOTTED into the patch a
  // send carries. A send clears a field's dirty marker only when the ack's snapshot still
  // equals the CURRENT count — i.e. no further edit has queued behind it anywhere in the chain
  // (pre-open review round 3). Checking "is this key still in `pendingLimits`" only caught an
  // edit queued in the SAME unsent patch; a newer edit that had already moved into its OWN,
  // separately-chained send was invisible to that check.
  const limitFieldRevision = useRef<Record<LimitField, number>>({ capDollars: 0, sets: 0, ownedOnly: 0, otherDecks: 0 });
  const sendLimits = useCallback(
    (patch: LimitsPatch, revisionAtSend: Partial<Record<LimitField, number>>): Promise<boolean> => {
      const keys = Object.keys(patch) as LimitField[];
      // The page's value for each field when this send LEAVES (read inside the chain, after any
      // earlier send's revalidation has landed): the hold ends once the page moves off it.
      const fromAtSend: Partial<Record<LimitField, string>> = {};
      limitsInFlight.current += 1;
      const sent = limitsChain.current
        .then(async (): Promise<boolean> => {
          try {
            keys.forEach((key) => {
              fromAtSend[key] = propLimitRef.current?.[key];
              sentLimitValues.current[key].add(limitWire(key, patch));
            });
            const result = await saveDeckLimits(deckId, patch);
            if (!result.ok) {
              setLimitsError(result.message);
              keys.forEach((key) => failedLimitFields.current.add(key));
              return false;
            }
            setLimitsError(null);
            // The fingerprint changed server-side, so a prior "unchanged" reading of this exact
            // gate no longer applies — re-read so the manifest and the gate reopen without
            // waiting for an unrelated navigation to revalidate the page (round 1). Stale until it lands, as the
            // focus refresh is.
            gateStaleRead.current = true;
            gateStaleRead.current = (await reread()) === null;
            setUnchangedShown(false);
            keys.forEach((key) => failedLimitFields.current.delete(key));
            const settled = keys.filter((key) => limitFieldRevision.current[key] === revisionAtSend[key]);
            if (settled.length > 0) {
              // Not cleared here: held until the page's facts catch up (see `heldLimits`).
              setHeldLimits((prev) => {
                const next = { ...prev };
                settled.forEach((key) => {
                  next[key] = { sent: limitWire(key, patch), from: fromAtSend[key] ?? "", ours: [...sentLimitValues.current[key]] };
                });
                return next;
              });
            }
            return true;
          } catch (e) {
            captureClientError("tuning.limits-save", e);
            setLimitsError(deckDescriptionCopy.limits.refused);
            keys.forEach((key) => failedLimitFields.current.add(key));
            return false;
          }
        })
        .finally(() => {
          limitsInFlight.current -= 1;
        });
      limitsChain.current = sent;
      return sent;
    },
    [deckId, reread],
  );
  const scheduleSend = useCallback((toSend: LimitsPatch) => {
    const keys = Object.keys(toSend) as LimitField[];
    const revisionAtSend: Partial<Record<LimitField, number>> = {};
    keys.forEach((key) => {
      revisionAtSend[key] = limitFieldRevision.current[key];
    });
    return sendLimits(toSend, revisionAtSend);
  }, [sendLimits]);
  const saveLimits = useCallback(
    (patch: LimitsPatch) => {
      const keys = Object.keys(patch) as LimitField[];
      // The restrictions are part of the request (round 3): an edit retires the confirm and any answer still out.
      intakeRev.current += 1;
      setSame(null);
      keys.forEach((key) => {
        limitFieldRevision.current[key] += 1;
      });
      setDirtyLimitFields((prev) => new Set([...prev, ...keys]));
      // A new edit supersedes any acknowledged value still waiting on the page.
      setHeldLimits((prev) => {
        if (!keys.some((key) => key in prev)) return prev;
        const next = { ...prev };
        keys.forEach((key) => delete next[key]);
        return next;
      });
      pendingLimits.current = { ...pendingLimits.current, ...patch };
      if (saveLimitsTimer.current !== null) clearTimeout(saveLimitsTimer.current);
      saveLimitsTimer.current = setTimeout(() => {
        saveLimitsTimer.current = null;
        const toSend = pendingLimits.current;
        pendingLimits.current = null;
        if (toSend !== null) void scheduleSend(toSend);
      }, 500);
    },
    [scheduleSend],
  );
  // The cap draft went invalid (non-empty, out of bounds) — cancel only ITS contribution to a
  // still-pending patch, leaving a sibling field's queued edit (sets, owned-only) untouched
  // (pre-open review round 2): without this, a valid cap edit typed moments earlier stays
  // queued and lands under an amount the field no longer shows.
  const cancelPendingCap = useCallback(() => {
    if (pendingLimits.current && "capDollars" in pendingLimits.current) {
      const { capDollars: _capDollars, ...rest } = pendingLimits.current;
      pendingLimits.current = Object.keys(rest).length > 0 ? rest : null;
    }
    // No send will ever carry this field now, so nothing will ever clear its dirty marker the
    // usual way — clear it here instead, so the reconciliation above redraws the field from the
    // AUTHORITATIVE server value on the very next render rather than leaving the cancelled
    // draft sitting indefinitely, looking saved (pre-open review round 4, previously missed).
    setDirtyLimitFields((prev) => {
      if (!prev.has("capDollars")) return prev;
      const next = new Set(prev);
      next.delete("capDollars");
      return next;
    });
  }, []);
  // Flushes any debounced-but-unsent edit now, and waits for it AND any send already in flight
  // to settle — `press` needs both before it can trust `stateRef` (pre-open review round 2).
  // `touched` is false only when there was truly nothing pending or in flight, which is what
  // lets `press` skip the extra read on the common path where no limit was ever edited.
  // `ok` reports every field currently in `failedLimitFields`, not just the LAST chain link's
  // own result — a successful sets-only send must not erase an earlier failed cap send's
  // refusal (pre-open review round 3).
  const flushLimitsNow = useCallback(async (): Promise<{ ok: boolean; touched: boolean }> => {
    if (saveLimitsTimer.current !== null) {
      clearTimeout(saveLimitsTimer.current);
      saveLimitsTimer.current = null;
    }
    const toSend = pendingLimits.current;
    pendingLimits.current = null;
    if (toSend !== null) {
      await scheduleSend(toSend);
      return { ok: failedLimitFields.current.size === 0, touched: true };
    }
    if (limitsInFlight.current === 0) return { ok: failedLimitFields.current.size === 0, touched: false };
    await limitsChain.current.catch((e) => { captureClientError("tuning.limits-chain", e); });
    return { ok: failedLimitFields.current.size === 0, touched: true };
  }, [scheduleSend]);
  useEffect(() => {
    return () => {
      if (saveLimitsTimer.current !== null) clearTimeout(saveLimitsTimer.current);
      const pending = pendingLimits.current;
      pendingLimits.current = null;
      // A tab switch within the debounce's pause unmounts this panel — flush rather than drop
      // the player's last edit (pre-open review round 1).
      if (pending !== null) void scheduleSend(pending);
    };
  }, [scheduleSend]);

  useEffect(() => {
    let live = true;
    // Shares `reread`'s ordering: a refresh asked while this read is out (a focus pick landing) is
    // newer, so this older snapshot records the baseline and settles but is not drawn over it (review round 1). When
    // no newer snapshot has landed (the refresh is still out, or failed), it is drawn as a fallback with the gate
    // marked stale, so the panel is never blank and a press re-reads before trusting it (review round 2).
    const mine = ++asked.current;
    deps.read(deckId, leftReview.current ? null : reviewRunId).then(
      (next) => {
        if (!live) return;
        if (!next && mine === asked.current) setReadFailed(true);
        // A reopened past run is not the deck's state on arrival: an ordinary read records the baseline.
        if (next && freshEachVisit && !next.review) {
          setBaseline(visitBaseline(deckId, "suggested", {
            okKey: okKeyOf(next.lastOkAt),
            // A pending run is drawn as running whatever the baseline says, and what it settles
            // to happened during this visit, so only a SETTLED run can be a prior visit's.
            runId: next.run && next.run.status !== "pending" ? next.run.id : null,
          }));
        }
        if (mine === asked.current) {
          setState(next);
          stateRef.current = next;
        } else if (stateRef.current === null) {
          setState(next);
          stateRef.current = next;
          gateStaleRead.current = true;
        }
        settledRef.current?.();
      },
      // A first read that fails draws nothing, as a deck with no reading does; a reopened run's
      // read says it did not load, as History's own view did.
      () => {
        if (!live) return;
        if (reviewRunId !== null && !leftReview.current) setReviewFailed(true);
        else if (mine === asked.current) setReadFailed(true);
        settledRef.current?.();
      },
    );
    return () => {
      live = false;
    };
  }, [deps, deckId, freshEachVisit, reviewRunId]);

  // Computed here, ahead of the `state === null` early return below, since the following effect
  // (every hook must run unconditionally) needs them as a dependency.
  const previewSteps = readSteps(facts, intent);
  const runStepsList = runSteps(facts, intent);

  // A run already in flight when the panel opened (another tab, a reload mid-run): reconstruct
  // the stagger from the run's own `createdAt` — review round 2 (previously missed): without
  // this, `ticked` stays null for the WHOLE run (the stagger only ever starts inside `pressRun`),
  // so every row sits at 0/N and the writing row never activates until the run finally settles.
  // Keyed on the run's own id, not on `ticked`, so setting `ticked` here does not immediately
  // retrigger (and tear down) this same effect.
  // Not while a reopened past run is shown: a newer run in flight is not this view's to draw.
  const watching = state?.run?.status === "pending" && !state.review ? state.run : null;
  const pendingRunId = watching ? watching.id : null;
  const pendingRunCreatedAt = watching ? watching.createdAt.getTime() : null;
  const watchedRunId = useRef<string | null>(null);
  useEffect(() => {
    if (pendingRunId === null || pendingRunCreatedAt === null) {
      // A WATCHED run (begun elsewhere, or before this mount) just settled: its reconstructed
      // stagger ends here, or `ticked` would hold the panel in its reading state over the result
      // it is waiting for. This panel's own press settles its own stagger in `pressRun`.
      if (watchedRunId.current !== null && ownRun.current === null) {
        setTicked(null);
        setWritingActive(false);
        setLongWait(false);
      }
      watchedRunId.current = null;
      return;
    }
    if (watchedRunId.current === pendingRunId) return;
    watchedRunId.current = pendingRunId;
    const elapsed = Date.now() - pendingRunCreatedAt;
    const already = Math.min(Math.max(0, Math.floor(elapsed / STAGGER_MS)), runStepsList.length);
    // This effect is reconstructing state from an external system — a run already under way,
    // read off its own `createdAt` — the case `use-card-search.ts` already disables this same
    // rule for, rather than deferring the call through a 0ms timer: that deferral raced a
    // synchronous `setTicked(null)` landing in the SAME tick in a test with no fake timers,
    // reviving `ticked`.
    setTicked(new Set(runStepsList.slice(0, already)));
    let localStagger: ReturnType<typeof setInterval> | null = null;
    if (already >= runStepsList.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWritingActive(true);
    } else {
      let i = already;
      localStagger = setInterval(() => {
        const step = runStepsList[i];
        i += 1;
        setTicked((prev) => new Set(prev ?? []).add(step));
        if (i >= runStepsList.length) {
          if (localStagger !== null) clearInterval(localStagger);
          localStagger = null;
          staggerTimer.current = null;
          setWritingActive(true);
        }
      }, STAGGER_MS);
      staggerTimer.current = localStagger;
    }
    let localLongWait: ReturnType<typeof setTimeout> | null = null;
    if (elapsed >= LONG_WAIT_MS) {
      setLongWait(true);
    } else {
      localLongWait = setTimeout(() => setLongWait(true), LONG_WAIT_MS - elapsed);
      longWaitTimer.current = localLongWait;
    }
    // A tick waits for the watch's own previous read: a read slower than the tick would otherwise be superseded by the
    // next one every time, and the panel would never draw the settled run (review round 2).
    let polling = false;
    const watchId = setInterval(() => {
      if (polling) return;
      polling = true;
      void reread().finally(() => { polling = false; });
    }, WATCH_MS);
    return () => {
      clearInterval(watchId);
      if (localStagger !== null) clearInterval(localStagger);
      if (localLongWait !== null) clearTimeout(localLongWait);
      staggerTimer.current = null;
      longWaitTimer.current = null;
    };
    // `runStepsList` is deliberately NOT a dependency below — it is a fresh array every render
    // (like `facts` itself), and listing it would tear this effect's interval down on every
    // unrelated re-render. `pendingRunId`/`pendingRunCreatedAt` (stable primitives) are what
    // this effect actually needs to re-run on; it reads the step list from whichever render's
    // closure is current when that happens, same as the rest of this component reads
    // `facts`/`intent`.
  }, [pendingRunId, pendingRunCreatedAt, reread]); // eslint-disable-line react-hooks/exhaustive-deps
  // The stagger and its long-wait timer are cleared on every unmount.
  useEffect(() => {
    return () => {
      if (staggerTimer.current !== null) clearInterval(staggerTimer.current);
      if (longWaitTimer.current !== null) clearTimeout(longWaitTimer.current);
    };
  }, []);

  // This press's own run, drawn in the form's place: it opens in view, in the commit that draws it (`landOnRun`), and focus
  // goes to its heading, since the pressed button is gone (never taken from a field the reader has moved on to). A run
  // begun elsewhere moves nothing under the reader.
  useLayoutEffect(() => {
    if (pressedRun.current === null || state?.run?.id !== pressedRun.current) return;
    pressedRun.current = null;
    landOnRun(headingRef.current);
    if (document.activeElement === document.body) headingRef.current?.focus({ preventScroll: true });
  }, [state]);

  // Aimed at a strategy, live against the list and the limits on screen. One the deck has since taken in whole is no aim any more.
  // Nor is one read for commanders the deck no longer has.
  const split = v2?.inDeck && toward && [...toward.leads].sort().join() === [...(v2.leads ?? [])].sort().join() ? splitToward(toward, v2.inDeck, { capCents: capDollars === null ? null : Math.round(capDollars * 100), sets: limitSets, ownedOnly, otherDecks }) : null;
  const aimed = split && split.missing.length > 0 ? split : null;
  // An aimed run looks for no cards, so it offers no new set to look in.
  const chips = v2 ? noticedChips(v2.noticed).filter((c) => !aimed || c.kind !== "new") : [];
  const aimLine = aimed && toward ? <TowardLine toward={toward} missing={aimed.missing} onChange={() => { changeIntake({ toward: null }); v2?.onChangeToward?.(); }} />
    : facts.focus && openLanding ? <IntakeFocusLine picks={focusPicks(facts)} onChange={openLanding} /> : null;

  // The firefly border's start point, measured off this panel's own box (`useAiSweepRef`).
  const sweepRef = useAiSweepRef();
  // Suggested changes' landing target (discovery R2, E11) is its tile in the Tuning hub, never this panel.
  const rootRef = sweepRef;

  if (state === null) {
    return reviewFailed ? (
      <section aria-labelledby="tuning-heading" className="rounded-[11px] px-[14px] py-[16px] md:rounded-[12px] md:px-[20px] md:py-[18px]"
        style={{ background: "var(--surface-sunken)", border: "1px solid var(--border)" }}>
        {review?.past ? <PastMeta past={review.past} version={null} /> : null}
        <h2 id="tuning-heading" tabIndex={-1} className="font-display text-[17px] font-semibold outline-none md:text-[19px]" style={{ color: "var(--fg)" }}>{copy.heading}</h2>
        <p className="mt-[8px] text-[13px]" style={{ color: "var(--fg-body)" }}>{tuningHubCopy.history.pastFailed}</p>
      </section>
    ) : readFailed || !v2 ? null : reviewRunId !== null ? <RunWaiting meta={review?.past ? <PastMeta past={review.past} version={null} /> : null} /> : hubHeld ? (
      // The hub already knows no credits can start a run: the hold at once, never the shape of a form that will not come.
      <section aria-labelledby="tuning-heading" className="rounded-[11px] px-[14px] py-[16px] md:rounded-[12px] md:px-[20px] md:py-[18px]"
        style={{ background: "var(--surface-sunken)", border: "1px solid var(--border)" }}>
        <h2 id="tuning-heading" tabIndex={-1} className="font-display text-[17px] font-semibold outline-none md:text-[19px]" style={{ color: "var(--fg)" }}>{copy.heading}</h2>
        <SuggestedHold allowance={hubHeld} />
      </section>
    ) : (
      <IntakeWaiting
        focusLine={aimLine}
        toward={aimed !== null}
        count={count}
        request={request}
        chips={chips}
        bracket={intakeCard}
        bracketIndex={intakeCard ? pickIndex(intakeCard, bracketPick) : 0}
        owned={ownedOnly}
        drift={v2.over !== 0 ? <DriftLine at={v2.at} over={v2.over} onTopOff={v2.onTopOff} onProposedCuts={v2.onProposedCuts} /> : null}
        reads={!!v2.hasOverview || !!facts.focus || (intent !== null && !v2.taglineUnread) || facts.gameCount > 0}
      />
    );
  }

  // A prior visit's set, and a prior visit's failed run, are hidden: the panel opens on its offer.
  // A press made over a hidden set runs anew (Hugh, 2026-10-11: "I don't want to see prior
  // suggestions, I just want a new one"), so it passes the `unchanged` gate as `anyway` does.
  // A reopened past run is never hidden as a prior visit's, nor retired by a commit since.
  const reviewing = !!state.review;
  const priorResult = !reviewing && isPriorResult(baseline, okKeyOf(state.lastOkAt));
  // A reopened run is what the reader asked for: a newer run's pending or failed state is not drawn
  // over it (as a prior visit's is not), until the reader presses for a new run here.
  const priorRun = reviewing || isPriorRun(baseline, state.run?.id);

  // Suggested changes v2 reads a run as running only while it is pending: its lines are drawn as they land (the wait),
  // so the watch's reconstructed stagger never holds the panel in a reading state of its own.
  const reading = (v2 ? false : ticked !== null) || (!reviewing && state.run?.status === "pending");
  // Suggested changes v2 (UI PR 6): a run being made draws the wait; a finished v2 run's lines draw the results, until
  // `New run` opens a fresh intake. A v10 run's set, once the switch is on, is read-only (spec §10, the cutover).
  const live = v2 && !reviewing && state.run?.status === "pending" && state.live ? state.live : null;
  if (live && watchedLive !== live.runId) setWatchedLive(live.runId);
  // Whether the shown run is a v2 run is the RUN's own record (its stored ask: a count), never the reader's switch. History
  // is what happened: a stored v2 run draws with the v2 results whatever the switch says now, never v10's Add/Reject or
  // "Apply all… the deck goes to 96" on a run whose contract keeps the deck at 99.
  const v2Ask = state.itemsAsk ?? null;
  if (v2 && !live && watchedLive !== null && v2Ask?.runId === watchedLive && finishSaid !== watchedLive) {
    setFinishSaid(watchedLive);
    const landed = state.items.filter(isLine);
    setAnnounced(deckTuningCopy.announce.readyLists(landed.filter((l) => l.side === "add").length, landed.filter((l) => l.side === "cut").length));
  }
  // Spent is read off the allowance itself, never off `gateReason`: that answers "unchanged" first,
  // and a player with no credits left on an unchanged deck must still see the press disabled.
  // Small items 7 (SC-Cost): a v2 run costs 1 credit or 2 (`unitsFor`), so the press asks whether THIS run can be funded, not
  // whether one credit is left. `short`: a 1-credit run would start, this one cannot, and the hold (`runHold`) stands in
  // the form's place. Every other press costs 1, and `spent` is exactly the shipped `!hasCredit`.
  // A player whose credits cover only a small run is offered no more than that.
  const twoFunding = runFunding(state.allowance, RUN_UNITS).source;
  const most = twoFunding === "short" || twoFunding === "spent" ? FULL_COUNT - 1 : MAX_COUNT;
  const shownCount = Math.min(count, most);
  const units = v2 ? unitsFor(aimed ? aimed.coming.length : shownCount) : 1;
  const funding = runFunding(state.allowance, units);
  const spent = funding.source === "spent";
  const short = funding.source === "short" ? funding : null;
  // The owner's share disables the press exactly as a spent allowance does, and only the note
  // under it changes: the share first, then spent.
  // Every card but the commander locked (Locked, never cut): nothing to cut, so the press is
  // disabled and the server refuses it before a credit is reserved (the gate's `allLocked`).
  const allLocked = !reading && state.allLocked ? state.allLocked : null;
  // Paused (the model-call switch is off) disables it the same way, with its own note.
  const stopped = state.allowance.ownerShare === true || state.allowance.paused === true;
  const blocked = spent || short !== null || stopped || allLocked !== null;

  async function press(anyway = false) {
    if (!state) return;
    // Held for the whole press, released on every exit by the `finally` below — not just the
    // preamble, since `reading`'s own disablement only starts once `setTicked(new Set())` runs further
    // down (pre-open review round 3). Stamped with THIS press's own token (bumped here, not
    // inside `pressRun`): the `finally` only clears it when the guard still names the token it set.
    if (preparingRun.current !== null) return;
    const mine = ++token.current;
    preparingRun.current = mine;
    try {
      setRefused(null);
      // A limit edited moments ago still has a pending or in-flight save — flush and wait for it
      // first, or this press can capture the OLD fingerprint and run stale the instant the save
      // lands (pre-open review round 2). LOOPED: an edit made DURING that wait (the controls stay
      // interactive until `reading` goes true) would otherwise sit outside the one snapshot this
      // flushed, and the run would start without it (round 3). `touched` false on the loop's
      // first pass is the common case (nothing to do with limits pending) and costs nothing
      // beyond the one check.
      let flushed = await flushLimitsNow();
      while (flushed.ok && flushed.touched && pendingLimits.current !== null) {
        flushed = await flushLimitsNow();
      }
      if (!flushed.ok) {
        setRefused(deckDescriptionCopy.limits.refused);
        return;
      }
      let current = flushed.touched ? stateRef.current : state;
      // A save's or a focus change's own re-read failed — `current` is the fingerprint from before it, not the one this
      // press must judge "unchanged" against. Checked on the FLAG alone, not `flushed.touched`:
      // a press made after that save (and its failed re-read) had already settled sees
      // `touched: false` here, since nothing was pending or in flight by the time THIS press
      // ran, but the flag itself survives across presses until a read actually lands (round 5).
      if (gateStaleRead.current) {
        current = await reread();
        gateStaleRead.current = current === null;
      }
      if (current === null) {
        setRefused(deckTuningCopy.run.refused);
        return;
      }
      // Snapshotted HERE, after every await above, never read from the outer closure further
      // down (review round 3): the field stays editable through the whole wait, so the ref's
      // value at this instant is what the player actually sees when the press is about to run.
      const typedNotes = notesRef.current;
      // "Additional notes" (H35, PR 4b, review round 2): notes are new input the model has never
      // seen, so a deck otherwise unchanged still has something new to read — the same bypass
      // `anyway` gives, never the OTHER gate reasons (in_flight, allLocked, allowance).
      if (!anyway && typedNotes.trim() === "" && gateReason(current)?.kind === "unchanged") {
        setUnchangedShown(true);
        setAnnounced(deckTuningCopy.announce.unchanged);
        return;
      }
      setUnchangedShown(false);
      await pressRun(mine, anyway, typedNotes);
    } finally {
      if (preparingRun.current === mine) preparingRun.current = null;
    }
  }

  // Suggested changes v2's press (UI PR 5): the intake's count, request and bracket choice, with a fresh run id. No
  // `unchanged` gate and no Suggest again anyway (spec §8): the server asks once instead (`SameRequest`), and
  // `confirmed` is that ask's `Run it again`. Nothing is reserved before the press; a limit edited moments ago is
  // flushed first, as v10's press does, since the run reads the saved limits.
  async function pressV2(confirmed = false) {
    if (!state) return;
    if (preparingRun.current !== null) return;
    const mine = ++token.current;
    preparingRun.current = mine;
    setSending(true);
    try {
      setRefused(null);
      let flushed = await flushLimitsNow();
      while (flushed.ok && flushed.touched && pendingLimits.current !== null) {
        flushed = await flushLimitsNow();
      }
      if (!flushed.ok) {
        setRefused(deckDescriptionCopy.limits.refused);
        return;
      }
      // Snapshotted after every await, as v10's notes are: what the intake shows as the press runs.
      const typed = intakeRef.current;
      // Change was pressed while the limits saved: that run is no longer the one on screen.
      if (typed.toward?.id !== toward?.id) return;
      const card = bracketCard(permitsRef.current, typed.toward?.needs?.bracket ?? null);
      const option = card ? card.options[pickIndex(card, typed.bracketPick)] : null;
      const opts: V2RunOpts = {
        ...(aimed && typed.toward ? { toward: typed.toward.id } : { requestedCount: Math.min(most, clampCount(typed.count)) }),
        ...(typed.request.trim() !== "" ? { request: typed.request } : {}),
        bracket: option ? { choice: option.choice, target: option.target, ...(option.low !== undefined ? { low: option.low } : {}) } : null,
        ...(confirmed ? { confirmed: true } : {}),
      };
      await pressRun(mine, false, "", opts);
    } finally {
      if (preparingRun.current === mine) {
        preparingRun.current = null;
        setSending(false);
      }
    }
  }

  // `notes` is `press`'s own post-await snapshot, passed explicitly (review round 3) rather than
  // read from the outer closure, which could still hold what the field showed before a limits
  // flush or re-read, not what it shows now.
  async function pressRun(mine: number, anyway: boolean, notes: string, v2Opts: V2RunOpts | null = null) {
    if (token.current !== mine) return;
    const runId = crypto.randomUUID();
    // A v2 press asks first and draws the reading only once a run is really reserved: it may come back "same request"
    // (nothing reserved, the action row asks) or refused, and neither flashes the reading state.
    if (v2Opts) {
      const rev = intakeRev.current;
      const answer = await deps.run(deckId, { ...v2Opts, runId }).catch(
        (e): DeckMutationResult => {
          captureClientError("tuning.run-v2", e);
          return { ok: false, message: deckTuningCopy.run.refused };
        },
      );
      // Counted once the run is reserved, whether or not its reader stays for it.
      if (!isSameRequest(answer) && answer.ok) captureEngagement("feature_used", { feature: "suggestions" });
      if (token.current !== mine) return;
      if (isSameRequest(answer)) {
        // The player edited the intake while the press was out: the answer names a request no longer on screen.
        if (intakeRev.current !== rev) return;
        setSame({ runId: answer.runId, at: answer.at, refunded: answer.refunded === true, units: answer.units ?? 1, nothing: answer.nothing === true });
        setAnnounced(answer.nothing ? v2Copy.intake.same.nothing(localDay(new Date(answer.at))) : v2Copy.intake.same.body(localDay(new Date(answer.at)), units));
        return;
      }
      setSame(null);
      if (!answer.ok) {
        setRefused(answer.message);
        setAnnounced(answer.message);
        // Re-read without drawing the reading state (review round 5): an `in_flight` refusal means a run started
        // elsewhere (another tab) after this panel's read, and only a fresh read arms the pending-run watcher for it.
        void reread();
        return;
      }
      if (review && !leftReview.current) { leftReview.current = true; review.leave?.(); }
      pressedRun.current = runId;
      if (v2Opts) {
        intakeRef.current = { ...intakeRef.current, sent: true };
        setVisitValue(deckId, "sc-intake", intakeRef.current);
      }
      setAnnounced(deckTuningCopy.announce.started);
      // The run's lines arrive through the panel's watch for a pending run (H1, P3): one read puts the pending run on
      // screen, and the watch re-reads it until it settles. A read that does not land is tried again before giving up.
      for (let tries = 0; tries < 3; tries += 1) {
        if (tries > 0) await new Promise((r) => setTimeout(r, AWAIT_RUN_POLL_MS));
        if (token.current !== mine) return;
        const first = await reread();
        if (token.current !== mine) return;
        if (first) {
          // Only now: with the read still out, a fresh intake let go of early would show the earlier run's results.
          setNewRun(false);
          return;
        }
      }
      setNewRun(false);
      setRefused(deckTuningCopy.run.refused);
      setAnnounced(deckTuningCopy.run.refused);
      return;
    }
    // Leaving a reopened past run only once a new run really starts: a preflight that refuses leaves
    // the reader on the run, its note and its way back intact.
    if (review && !leftReview.current) { leftReview.current = true; review.leave?.(); }
    ownRun.current = runId;
    setTicked(new Set());
    setWritingActive(false);
    setLongWait(false);
    setAnnounced(deckTuningCopy.announce.started);
    // Settled to a result whatever happens, so an unexpected throw is a refusal like any other.
    const running = deps.run(deckId, { ...(anyway ? { anyway: true } : {}), runId, notes }).catch(
      (e): DeckMutationResult => {
        captureClientError("tuning.run", e);
        return { ok: false, message: deckTuningCopy.run.refused };
      },
    );
    // The checklist ticks on a pure client-side stagger (H35, PR 3), never on a real read
    // landing — it shows the page's own already-known figures. A result that lands before the
    // stagger finishes ticks the remaining rows at once, below, rather than waiting it out.
    if (runStepsList.length === 0) {
      setTicked(new Set());
      setWritingActive(true);
    } else {
      let i = 0;
      staggerTimer.current = setInterval(() => {
        if (token.current !== mine) {
          if (staggerTimer.current !== null) clearInterval(staggerTimer.current);
          staggerTimer.current = null;
          return;
        }
        // Snapshotted now, not read inside the `setTicked` updater: React may defer running that
        // updater past this tick's own synchronous end, by which point a later tick has already
        // moved `i` on — the updater would then add whatever step `i` points to AT THAT TIME,
        // not the one this tick meant.
        // Snapshotted now, not read inside the `setTicked` updater: React may defer running that
        // updater past this tick's own synchronous end, by which point a later tick has already
        // moved `i` on — the updater would then add whatever step `i` points to AT THAT TIME,
        // not the one this tick meant.
        const step = runStepsList[i];
        i += 1;
        setTicked((prev) => {
          const next = new Set(prev ?? []);
          next.add(step);
          return next;
        });
        if (i >= runStepsList.length) {
          if (staggerTimer.current !== null) clearInterval(staggerTimer.current);
          staggerTimer.current = null;
          setWritingActive(true);
        }
      }, STAGGER_MS);
    }
    longWaitTimer.current = setTimeout(() => {
      if (token.current === mine) setLongWait(true);
    }, LONG_WAIT_MS);
    const result = await running;
    // Counted once the run is reserved, whether or not its reader stays for it.
    if (result.ok) captureEngagement("feature_used", { feature: "suggestions" });
    // The action returns once the run is reserved; the server finishes it after the response. Read
    // until it settles, so the checklist keeps going and the result is drawn when it lands.
    const waited = result.ok
      ? await awaitRunSettled(() => deps.read(deckId, leftReview.current ? null : reviewRunId), runId, {
        aborted: () => token.current !== mine,
      })
      : null;
    // Checked BEFORE touching the timer refs, not after (review fix): `staggerTimer`/
    // `longWaitTimer` are this component's shared refs, and a superseded press (the panel left)
    // must not reach in and clear timers that are no longer its own.
    if (token.current !== mine) return;
    if (staggerTimer.current !== null) {
      clearInterval(staggerTimer.current);
      staggerTimer.current = null;
    }
    if (longWaitTimer.current !== null) {
      clearTimeout(longWaitTimer.current);
      longWaitTimer.current = null;
    }
    // The result landed — tick every row at once, covering both the common case (the stagger
    // already finished) and an early result that beat it (STATES §3: "ticks the rest at once").
    setTicked(new Set(runStepsList));
    setWritingActive(false);
    ownRun.current = null;
    // Token-checked AFTER the read too: a panel left while this read is in flight must not be
    // drawn or announced over.
    const next = waited ?? await deps.read(deckId, leftReview.current ? null : reviewRunId).catch((e) => {
      captureClientError("tuning.read-after-run", e);
      return null;
    });
    if (token.current !== mine) return;
    if (next) {
      setState(next);
      stateRef.current = next;
    }
    setTicked(null);
    setLongWait(false);
    if (!result.ok) {
      setRefused(result.message);
      setAnnounced(result.message);
      return;
    }
    // The run itself landed (`result.ok`), but the closing read that would show it failed or
    // came back empty. Without this, the panel fell through below with `next` null, computed no
    // failure (there was nothing to read it off), and announced "ready" with 0 items while
    // `state` stayed whatever it was BEFORE this press — the empty form, on a deck's first run.
    // A reader who waited through "taking longer than expected" then saw the press silently
    // undone. Surfaced as a refusal instead: the same message a stale tab's replayed request
    // gets (`deckTuningCopy.run.refused`), since both are "we cannot show you this read".
    if (!next) {
      setRefused(deckTuningCopy.run.refused);
      setAnnounced(deckTuningCopy.run.refused);
      return;
    }
    const failure = next.run?.status === "failed" ? failureCopy(next.run.errorClass) : null;
    // `result.ok` alone does not mean a set of suggestions landed — `runTuning` answers ok after
    // persisting a run that itself failed (e.g. `upstream_busy`, `locked_only`, `ungrounded`),
    // review round 1. Round 2: `!failure` alone is not enough either — a closing read that
    // failed or returned a run in some OTHER non-`ok` status is also not a success, and must
    // not be read as one just because it also isn't the `failed` branch. Only an explicit `ok`
    // clears the note.
    if (next.run?.status === "ok") changeNotes("");
    const nextLines = next.items.filter(isLine);
    setAnnounced(failure ? failure.heading
      : nextLines.length > 0
        ? deckTuningCopy.announce.readyLists(nextLines.filter((l) => l.side === "add").length, nextLines.filter((l) => l.side === "cut").length)
        : deckTuningCopy.announce.ready(next.items.length));
    headingRef.current?.focus();
  }

  /** After a row's answer: announce it and read again. False when the re-read failed or a newer
   *  read superseded it, so the row keeps drawing its answer rather than falling back to a verdict
   *  the drawn state never moved; a newer read that lands moves the row's server verdict itself. */
  async function settled(announce: string): Promise<boolean> {
    setAnnounced(announce);
    return (await reread()) !== null;
  }

  // The absent description row's own "Describing in place" editor (STATES §3 state 2, review
  // fix): `AnalysisEmpty`'s empty-state field is a different, mutually exclusive mount — this
  // panel only exists once a reading has happened — so the row opens its own small editor
  // instead of trying to reach that field.
  function describeDeck() {
    setDescDraft(intent ?? "");
    setDescRefused(null);
    setDescribing(true);
  }
  function cancelDescribing() {
    setDescribing(false);
    setDescRefused(null);
  }
  async function saveDescribing() {
    if (!onSaveDescription) return;
    setDescSaving(true);
    try {
      // Normalized the same way `saveIntent` stores it (trimmed, blank mapped to null) — review
      // round 2: comparing the RAW draft against the server's normalized `facts.intent` meant a
      // value with surrounding whitespace, or an explicit clear, never matched, leaving
      // `savedIntent` set indefinitely and blocking a LATER external edit from syncing in.
      const normalized = normalizeIntent(plainText(descDraft));
      const result = await onSaveDescription(descDraft).catch(
        (e): DeckMutationResult => {
          captureClientError("tuning.description-save", e);
          return { ok: false, message: deckDescriptionCopy.description.refused };
        },
      );
      if (!result.ok) {
        setDescRefused(result.message);
        return;
      }
      setIntent(normalized);
      setSavedIntent(normalized);
      setDescribing(false);
      setAnnounced(deckDescriptionCopy.announce.descriptionSaved);
    } finally {
      setDescSaving(false);
    }
  }

  // ── The body ──────────────────────────────────────────────────────────
  let body: ReactNode;
  let primary: { label: string; again: boolean } = { label: copy.suggest, again: false };
  let note: string | null = null;
  let neverRun = false;

  const failure = !reading && !priorRun && state.run?.status === "failed" ? failureCopy(state.run.errorClass) : null;
  // "Refusal" (STATES §3 state 9): AnalysisBanner's own frame, one sentence, no button, above
  // the set — never the generic Failure chrome. Only `ungrounded` carries a `refusal` the
  // validator can name; `locked_only` keeps its own established copy (F10, Hugh 2026-09-25).
  const refusal = !reading && !priorRun && state.run?.status === "failed" && state.run.errorClass === "ungrounded"
    ? state.run.requestedCount != null
      // A v2 run that kept nothing: what its credits did, which the validator's reasons never say.
      ? (state.run.validationReport?.v2?.charge?.outcome === "spent" ? v2Copy.short.noneMiss : v2Copy.short.none)(unitsFor(state.run.requestedCount))
      : refusalBody(state.run.validationReport?.refusal ?? { reason: "nothingLeft" })
    : null;
  // A failed or stopped re-run (an old `cancelled` row, from before Stop was removed) leaves the
  // set it would have replaced on screen, still open.
  const hasSet = !reading && (reviewing || !state.retired) && !priorResult && state.items.length > 0;
  const neverRunRows = manifestRows(facts, intent, null, previewSteps);
  // "Describing in place" (STATES §3 state 2) replaces the checklist with its own editor; Cancel
  // and a successful Save both return to the ordinary checklist.
  const checklist = describing ? (
    <DescribingInPlace
      value={descDraft}
      onChange={setDescDraft}
      onSave={() => void saveDescribing()}
      onCancel={cancelDescribing}
      saving={descSaving}
      refused={descRefused}
    />
  ) : (
    <ManifestRows rows={neverRunRows} onLogGame={onLogGame} onDescribe={describeDeck} />
  );

  const v2Lines = state.items.filter(isLine);
  const runView = live !== null || (v2Ask !== null && hasSet && !newRun);
  if (runView) {
    const runId = live ? live.runId : v2Ask!.runId;
    body = (
      <>
      {/* A rerun that failed leaves the earlier set on screen: its failure is said above it, as a v10 set's is. */}
      {failure ? (refusal ? <AnalysisBanner variant="note" sentence={refusal} /> : <Failure failure={failure} />) : null}
      {failure && !live && state.lastOkAt ? (
        <h3 data-sc-from-run="" className="m-0 mt-[18px] font-display text-[15px] font-semibold" style={{ color: "var(--fg)" }}>
          {v2Copy.fromRun(localDay(state.lastOkAt))}
        </h3>
      ) : null}
      <SuggestedChangesRun
        key={runId}
        runId={runId}
        deckId={deckId}
        ask={live ? live.ask ?? null : v2Ask}
        lines={live ? live.items.filter(isLine) : v2Lines}
        live={live}
        startedAt={live ? state.run?.createdAt ?? null : null}
        report={live ? null : state.itemsValidationReport}
        // A run being made was started by this build, whose prompt asks for the order.
        strongestFirst={live !== null || state.itemsStrongestFirst === true}
        permits={permits}
        listKey={listKey}
        declared={facts.declared ?? null}
        newestPriceAsOf={live ? live.newestPriceAsOf : state.newestPriceAsOf}
        figures={runFigures ?? { typeCounts: {}, roles: v2?.noticed.roles ?? [] }}
        drift={v2 && v2.over !== 0 ? { at: v2.at, over: v2.over, onTopOff: v2.onTopOff, onProposedCuts: v2.onProposedCuts } : null}
        finishedHere={!live && watchedLive === runId}
        readFrom={live ? null : <ReadFrom state={state} facts={facts} />}
        actions={deps.v2 ?? SERVER.v2!}
        onChanged={reread}
        onAnnounce={setAnnounced}
        onNewRun={openNewRun}
        // With the reader's switch off, a stored v2 run is drawn read-only (ruling F2(a)): its rows, picks and receipt stay,
        // no Apply, Undo or pick control, since the v2 actions refuse a reader with the switch off.
        readOnly={(reviewing && state.retired !== null) || v2 === null}
        // A stored run read with v2 off takes History C's box (Small items 8, item 5), opened from History or from the
        // tile. A run with no History row takes its day from the run itself.
        past={(reviewing && review?.past) || (v2 === null && !live) ? {
          date: review?.past ? historyDay(review.past.at) : state.run?.createdAt ? historyDay(state.run.createdAt.toISOString()) : "",
          stale: state.retired !== null || v2 === null,
          version: state.review?.readVersion ?? null, moved: state.review?.moved ?? null,
        } : null}
        credits={{ left: freeCount(state.allowance), total: state.allowance.limit }}
      />
      </>
    );
  } else if (reading) {
    const runRows: ManifestRow[] = [
      ...manifestRows(facts, intent, ticked ?? new Set(), runStepsList),
      { kind: "writing", label: descriptionManifest.writing, active: writingActive },
    ];
    body = (
      <>
        <div className="mt-[14px] flex flex-col items-center gap-[10px] text-center md:mt-[12px] md:flex-row md:items-center md:gap-[20px] md:text-left">
          <span className="md:hidden"><FanShuffle size="phone" /></span>
          <span className="hidden md:inline-flex"><FanShuffle size="desktop" /></span>
          <span className="flex min-w-0 flex-1 flex-col gap-[10px] md:gap-[6px]">
            <span className="font-display text-[15px] font-semibold md:text-[16px]" style={{ color: "var(--fg)" }}>
              {copy.loadingHeading}
            </span>
            <span className="text-[12.5px] leading-[1.55] md:text-[13.5px] md:leading-[1.6]" style={{ color: "var(--fg-body)" }}>
              {copy.loadingLead}
            </span>
          </span>
        </div>
        <ManifestRows rows={runRows} writingLong={longWait ? descriptionManifest.writingLong : null} />
      </>
    );
  } else if (state.retired && !priorResult && !reviewing) {
    // A failed run after a commit still says it failed, over the retired lead.
    if (failure) primary = { label: deckTuningCopy.failure.retry, again: false };
    body = (
      <>
        {failure ? (refusal ? <AnalysisBanner variant="note" sentence={refusal} /> : <Failure failure={failure} />) : null}
        <Lead>{copy.retiredLead(state.retired.from, state.retired.to)}</Lead>
        {checklist}
      </>
    );
  } else if (hasSet && v2Ask === null) {
    // A v2 run's set is drawn only by its run view: after New run it gives way to the fresh intake, never this v10 set.
    const total = state.items.length;
    const applied = state.items.filter((i) => overrides.verdictOf(i) === "accepted").length;
    const rejected = state.items.filter((i) => overrides.verdictOf(i) === "dismissed").length;
    const answered = applied + rejected === total;
    const lines = state.items.filter(isLine);
    const pairs = state.items.filter((i) => !isLine(i));
    const lists = lines.length > 0;
    // A reopened run's own report, never the newest run's (the `fresh` captions below read it).
    const dropped = reviewing ? 0 : state.run?.status === "ok" ? state.run.droppedCount : 0;
    primary = { label: failure ? deckTuningCopy.failure.retry : copy.again, again: true };
    // The results lead is a desktop line, and the no-games set (D2) draws none at either width.
    const lead = failure || (state.gameCount === 0 && !answered) ? null : lists ? (answered
      ? deckTuningCopy.lists.allDoneLead(applied, rejected)
      : dropped > 0 ? deckTuningCopy.lists.fewerLead(cap(numberWord(dropped))) : deckTuningCopy.lists.resultsLead)
      : answered
      ? total === 1 ? copy.allDoneLeadOne(applied === 1) : copy.allDoneLead(numberWord(total), applied, rejected)
      : dropped > 0
        ? total === 1 ? copy.fewerLeadOne(cap(numberWord(dropped))) : copy.fewerLead(cap(numberWord(total)), cap(numberWord(dropped)))
        : total === 1 ? copy.resultsLeadOne : copy.resultsLead(cap(numberWord(total)));
    // "tooMany" (H35, PR 4a): the model handed back more survivors than the five shown, named
    // before the player wonders where the rest went. `fresh` only — an already-answered run has
    // moved past the question this caption answers.
    const report = reviewing ? null : state.run?.validationReport;
    const tooMany = !failure && !answered && report && report.survivedCount > report.keptCount
      ? deckDescriptionCopy.refusal.tooMany
      : null;
    // "Owned only" with nothing owned that fits: the additions are cards to buy. Named before the
    // lists for the same reason `tooMany` is, and `fresh` only.
    const ownedNone = !failure && !answered && report?.ownedNone ? deckDescriptionCopy.refusal.ownedNone : null;
    // Too few held up for the answer to cost a credit: said before the lists, `fresh` only, in the same frame.
    const refunded = !failure && !answered && report?.refunded ? deckDescriptionCopy.refusal.refunded(numberWord(report.keptCount)) : null;
    body = (
      <>
        {failure ? (refusal ? <AnalysisBanner variant="note" sentence={refusal} /> : <Failure failure={failure} />) : null}
        {answered ? null : <ReadFrom state={state} facts={facts} />}
        {ownedNone ? <AnalysisBanner variant="note" sentence={ownedNone} /> : null}
        {refunded ? <AnalysisBanner variant="note" sentence={refunded} /> : null}
        {tooMany ? <AnalysisBanner variant="note" sentence={tooMany} /> : null}
        {unchangedShown ? (
          <Unchanged state={state} intent={intent} fix={facts.fix} />
        ) : lead ? (
          <Lead desktopOnly={!answered} wide>{lead}</Lead>
        ) : null}
        {v2 ? <AnalysisBanner variant="note" sentence={v2Copy.pastRun} /> : null}
        {pairs.length > 0 ? (
          // A v10 set once Suggested changes v2 is on is read-only (spec §10): a pair's answers are gone, its cards still open.
          <CardSet cards={pairs.filter((p) => p.applies && p.verdict === "pending").flatMap((p) => [
            { oracleId: p.cutOracleId, name: p.cutName, imageUri: p.cutImageUri },
            { oracleId: p.addOracleId, name: p.addName, imageUri: p.addImageUri },
          ])}>
          <ul className={`mt-[14px] flex flex-col ${answered ? "gap-[6px]" : "gap-[12px] md:gap-[8px]"}`}>
            <ArrivalOrder>{pairs.map((item) => (
              <li key={item.id}>
                <SuggestionCard
                  item={item as PairItem}
                  permits={permits}
                  newestPriceAsOf={state.newestPriceAsOf}
                  actions={deps.card}
                  onSettled={settled}
                  readOnly={v2 !== null}
                />
              </li>
            ))}</ArrivalOrder>
          </ul>
          </CardSet>
        ) : null}
        {lists ? (
          <SuggestionLists
            lines={lines}
            deckSize={facts.cards}
            permits={permits}
            newestPriceAsOf={state.newestPriceAsOf}
            actions={deps.card}
            onSettled={settled}
            readOnly={v2 !== null}
          />
        ) : null}
      </>
    );
    if (applied + rejected > 0 && !answered) note = lists ? deckTuningCopy.lists.tallyOf(applied, total, rejected) : copy.tally(applied, total, rejected);
  } else if (failure) {
    body = refusal ? <AnalysisBanner variant="note" sentence={refusal} /> : <Failure failure={failure} />;
    // No set is on screen, so the press replaces nothing: the first-run note.
    primary = { label: deckTuningCopy.failure.retry, again: false };
  } else {
    // Never run, or a run with nothing to show (an old `cancelled` row): the lead the evidence supports, and what will be read.
    neverRun = true;
    // Suggested changes v2: the intake below carries its own lead, and the steps say what the run reads.
    body = v2 ? null : (
      <>
        <Lead>
          {allLocked !== null
            ? lockedCardsCopy.tuning.allLocked(allLocked)
            : facts.gameCount === 0
            ? copy.noGamesLead
            : facts.fix === null
              ? copy.unmarkedLead(cap(numberWord(facts.gameCount)))
              : copy.readyLead(cap(numberWord(facts.gameCount)), axisName(facts.fix.key), facts.fix.hurt, facts.gameCount)}
          {allLocked === null && facts.focus ? ` ${copy.focusLead(focusName(facts.focus))}` : null}
        </Lead>
        {checklist}
      </>
    );
  }
  // Suggested changes v2's wait and results stand in for the intake, its action row and its foot.
  const v2RunView = runView;
  // No run can start: the reason and the ways on stand in the form's place, so nobody fills in a form they cannot send.
  const hold = v2 && !reading && !v2RunView ? runHold(state.allowance, units) : null;
  // A failure's own note rides in the action row beside Try again, ahead of the credit line.
  if (failure?.note) note = note ? `${failure.note} · ${note}` : failure.note;

  const credit = state.allowance.paused
    ? creditsCopy.paused
    : state.allowance.ownerShare
    ? creditsCopy.ownerShare(new Date())
    : spent
      // When a credit comes BACK is `reopensAt`: `nextAt` is only the first to leave, and with
      // more counted than the limit the reader still has none left at that time.
      ? creditSpent(state.allowance)
      : primary.again
        ? creditAgain(state.allowance)
        : creditFirst(state.allowance);
  // With every card locked, the CREDIT line gives way to the one fact that matters: nothing is spent.
  // The state's own note (a set's tally, a failure's note) stays. Outside the never-run lead, where
  // the sentence is the lead, it joins the note so every state says why the press is disabled.
  // Held as parts: each copy row draws in its own span (CopyLines); `lockedNote` is the same words as one string, for gating.
  const lockedParts = allLocked === null
    ? null
    : neverRun && !v2
      ? [lockedCardsCopy.tuning.allLockedNote]
      : [lockedCardsCopy.tuning.allLocked(allLocked), lockedCardsCopy.tuning.allLockedNote];
  const lockedNote = lockedParts === null ? null : lockedParts.join(" ");
  const tail = lockedNote ?? credit;
  // SC-Cost B, D and E: a 2-credit run that can start names its source and why it is 2. Only where the credit line is
  // what the row says (never under the owner's share or every card locked); a state's own note still leads it.
  const two = lockedNote === null && !state.allowance.ownerShare && !state.allowance.paused ? creditTwo(state.allowance, funding, new Date(), primary.again === true) : null;
  const v2Drift = v2 !== null && v2.over !== 0;
  const noteLine = note ? `${note} · ${tail}` : tail;
  // v2 stacks its credit line: what the run uses, then what the player holds, so no line is packed. A line
  // with no `Uses a credit.` ahead of its count (nothing left, a pause, a note) stays whole, on the second.
  const usesOne = creditsCopy.usesCredit("").split(" .")[0];
  const v2Uses = !v2 || lockedParts ? null : two ? two.lead : noteLine.startsWith(`${usesOne} `) ? usesOne : null;
  const v2Holds = two ? two.count : v2Uses ? noteLine.slice(usesOne.length + 1) : noteLine;
  // v2 retires the `unchanged` gate and Suggest again (spec §8): one press, always Suggest changes, held off while the
  // deck is not at 99 (README item 1).
  // Nor can one aimed at a strategy whose every missing card the limits leave out: the line under them says so.
  const sendOff = blocked || v2Drift || aimed?.coming.length === 0;
  // Waiting wins over unavailable until the answer (pending pattern K5).
  const sendDim = sendOff && !sending;
  const primaryLabel = v2 ? v2Copy.intake.send : unchangedShown ? copy.unchangedCta : primary.label;
  const limitsBox = (
    <>
      <TuningLimitsBox
        sets={printedInSets}
        capDollars={capDollars}
        onCapChange={(next) => {
          setCapDollars(next);
          saveLimits({ capDollars: next });
        }}
        onCapDraftInvalid={cancelPendingCap}
        selectedSets={limitSets}
        onSetsChange={(next) => {
          setLimitSets(next);
          saveLimits({ sets: next });
        }}
        ownedOnly={ownedOnly}
        onOwnedOnlyChange={(next) => {
          setOwnedOnly(next);
          saveLimits({ ownedOnly: next });
        }}
        otherDecksOffered={v2 !== null}
        otherDecks={otherDecks}
        onOtherDecksChange={(next) => {
          setOtherDecks(next);
          saveLimits({ otherDecks: next });
        }}
      />
      {limitsError ? <MutationError message={limitsError} /> : null}
    </>
  );

  return (
    <VerdictOverridesProvider value={overrides.value}>
    <section
      ref={rootRef}
      aria-labelledby="tuning-heading"
      aria-busy={reading || undefined}
      className={`rounded-[11px] px-[14px] py-[16px] md:rounded-[12px] md:px-[20px] md:py-[18px]${reading ? " ai-sweep" : ""}`}
      style={{
        background: "var(--surface-sunken)",
        border: `1px solid ${reading ? "var(--accent)" : "var(--border)"}`,
      }}
    >
      {/* A v2 run History reopened (History B and C): its way back and what it was, above the heading. Gone with `New run`. */}
      {reviewing && review?.past && !newRun ? <PastMeta past={review.past} version={state.review?.readVersion ?? null} /> : null}
      <div className="flex items-center gap-[12px]">
      <h2
        id="tuning-heading"
        ref={headingRef}
        tabIndex={-1}
        className="font-display text-[17px] font-semibold outline-none md:text-[19px]"
        style={{ color: "var(--fg)" }}
      >
        {copy.heading}
      </h2>
      {/* Suggested changes v2's results: `New run` opens a fresh intake (Results and History boards). Not while one is being
          made. */}
      {v2RunView && !live ? (
        <button
          type="button"
          onClick={openNewRun}
          className="ml-auto inline-flex h-[44px] items-center justify-center whitespace-nowrap rounded-[7px] px-[12px] text-[12.5px] font-semibold md:h-[32px] text-[color:var(--accent-text)] [border:1px_solid_var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors"
        >
          {v2Copy.run.newRun}
        </button>
      ) : null}
      </div>
      {body}
      {/* The in-panel ask is gone (H35): the description's one door before a first reading is
          now the empty-state field, above the press, with the pencil as its second door. */}

      {/* "Kept for this deck" (H35, PR 2): drawn above the action row whenever a reading is not
          in flight (STATES §3 states 1/3/8). No run-wiring yet — a press still reads whatever
          the fingerprint already covers (PR 4a wires the limits into the prompt itself); this
          box only persists what the player sets. */}
      {reading || v2 || v2RunView ? null : (
        <div className="mt-[16px] md:mt-[18px]">
          {limitsBox}
        </div>
      )}

      {/* "Additional notes" (H35, PR 3): one note per press, never saved — placed below the
          limits box, above the action row (STATES §3 states 1/3). Hidden while reading, same as
          the limits box, since its text becomes a checklist row instead. */}
      {reading || v2 || v2RunView ? null : (
        <div className="mt-[16px] md:mt-[18px]">
          {/* The foot words are the shared TAG_A_CARD_WORDS, the same as the Suggested changes request box. */}
          <TuningNotesField value={notes} onChange={changeNotes} labelRow />
        </div>
      )}

      {/* Suggested changes v2 (UI PR 5): the intake's three steps in place of Additional notes, the Kept for this deck
          box as step 3. Hidden while reading, as the two it replaces are. */}
      {hold ? <SuggestedHold allowance={state.allowance} units={units} /> : null}
      {reading || !v2 || v2RunView || hold ? null : (
        <div className="mt-[14px] md:mt-[16px]">
          {aimLine}
          <SuggestedChangesIntake
            count={shownCount}
            most={most}
            more={<HoldMore allowance={state.allowance} />}
            onCount={(n) => changeIntake({ count: n })}
            request={request}
            onRequest={(next) => changeIntake({ request: next })}
            chips={chips}
            bracket={intakeCard}
            bracketIndex={intakeCard ? pickIndex(intakeCard, bracketPick) : 0}
            onBracket={(i) => {
              const o = intakeCard?.options[i];
              changeIntake({ bracketPick: o && o.choice !== "keep" ? { choice: o.choice, target: o.target } : null });
            }}
            restrictions={limitsBox}
            toward={aimed ? { missing: aimed.missing.length, out: aimed.out.map((c) => c.name), needs: toward?.needs ? { name: toward.name, bracket: toward.needs.bracket } : null } : null}
          />
        </div>
      )}
      {reading || !v2 || !v2Drift || v2RunView || hold ? null : <DriftLine at={v2.at} over={v2.over} onTopOff={v2.onTopOff} onProposedCuts={v2.onProposedCuts} />}

      {/* THE ACTION ROW: one band in every state, the one primary first. A v2 press answered "same request" asks in
          its place (Intake board D), until the reader answers or changes an input. */}
      {v2RunView || hold ? null : !reading && v2 && same ? (
        <SameRequestConfirm
          at={same.at}
          // Off 99 (or with no credit) a run would be refused: held off with Send, the confirm kept so its question
          // stands when the deck is back at 99.
          onAgain={() => { if (!sendOff) void pressV2(true); }}
          againOff={sendDim}
          pending={sending}
          nothing={same.nothing}
          units={units}
          onOpen={openRun ? () => openRun("suggested", same.runId, same.at, suggestedTier({ units: same.units, status: same.refunded ? "refunded" : "spent" })) : null}
        />
      ) : (
      <div
        className={`mt-[16px] flex flex-col gap-[9px] pt-[15px] md:mt-[18px] md:min-h-[56px] md:flex-row md:flex-wrap md:items-center md:pt-[16px] ${reading ? "md:gap-[12px]" : "md:gap-[16px]"}`}
        style={{ borderTop: "1px solid var(--border)" }}
      >
        {reading ? (
          <>
            <div className="flex gap-[8px] md:gap-[12px]">
              <span
                aria-disabled="true"
                className="flex h-[44px] flex-[2] items-center justify-center rounded-[8px] text-[13.5px] font-semibold md:h-auto md:flex-none md:px-[20px] md:py-[11px] md:text-[14px]"
                style={{ color: "var(--fg-muted)", border: "1px solid var(--border-strong)" }}
              >
                {copy.reading}
              </span>
            </div>
            <span className="-mt-[1px] text-center font-mono text-[9.5px] md:mt-0 md:text-left md:text-[11px]" style={{ color: "var(--fg-faint)" }}>
              {writingActive
                ? descriptionManifest.progressWriting(runStepsList.length, runStepsList.length)
                : manifest.progress(ticked?.size ?? 0, runStepsList.length)}
            </span>
          </>
        ) : (
          <>
            {v2 && state.misses ? (
              <p data-sc-misses="" className="w-full text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-body)", textWrap: "pretty" }}>{v2Copy.intake.misses(state.misses, units)}</p>
            ) : null}
           <button
              type="button"
              onClick={() => (sendOff ? undefined : v2 ? void pressV2() : void press(unchangedShown || failure !== null || priorResult || reviewing))}
              aria-disabled={sendOff || undefined}
              {...waiting(sending)}
              className={`${BUSY_HOST} h-[44px] w-full rounded-[8px] text-[13.5px] font-semibold md:h-auto md:w-auto md:px-[20px] md:py-[11px] md:text-[14px] ${sendDim ? "cursor-default text-[color:var(--fg-disabled)] [border:1px_solid_var(--border-strong)]" : "text-[color:var(--accent-text)] [border:1px_solid_var(--accent)] hover:bg-[color:color-mix(in_oklab,var(--accent)_10%,transparent)] transition-colors"}`}
            >
              {v2 ? <SteadyLabel hold={[v2Copy.intake.send, v2Copy.intake.sending]}>{sending ? v2Copy.intake.sending : primaryLabel}</SteadyLabel> : primaryLabel}
            </button>
            {v2 && !lockedParts ? (
              <span
                data-sc-credit-line=""
                className={`mt-[5px] flex flex-col gap-[6px] text-center md:mt-0 md:gap-[3px] md:text-left ${blocked ? "md:max-w-[380px]" : ""}`}
              >
                {v2Uses || (two && note) ? (
                  <span className="text-[13px] leading-[1.5]" style={{ color: "var(--fg-body)", textWrap: "pretty" }}>
                    {two && note ? `${note} · ` : null}
                    {v2Uses}
                    {two?.why ? <>{" "}<span style={{ color: "var(--fg-muted)" }}>{two.why}</span></> : null}
                  </span>
                ) : null}
                <span className="font-mono text-[11px] leading-[1.6]" style={{ color: "var(--fg-muted)" }}>
                  <CreditsText text={v2Uses ? v2Holds.replace(/\.$/, "") : v2Holds} />
                </span>
              </span>
            ) : (
              <span
                data-sc-credit-line=""
                className={`text-center font-mono text-[9.5px] leading-[1.55] md:text-left md:text-[11px] md:leading-[1.5] ${blocked ? "md:max-w-[380px]" : ""}`}
                style={{ color: "var(--fg-faint)" }}
              >
                {two ? (
                  <>
                    {note ? `${note} · ` : null}
                    {two.lead}{" "}
                    {two.why ? <><span style={{ color: "var(--fg-body)" }}>{two.why}</span>{" "}</> : null}
                    <CreditsText text={two.count} />
                  </>
                ) : lockedParts ? (
                  <>
                    {note ? `${note} · ` : null}
                    <CopyLines lines={lockedParts} />
                  </>
                ) : (
                  <CreditsText text={noteLine} />
                )}
              </span>
            )}
          </>
        )}
      </div>
      )}
      {refused ? <MutationError message={refused} /> : null}
      {reading || !v2 || v2RunView ? null : (
        <IntakeReads
          parts={hold ? [] : [
            ...(v2.hasOverview ? [v2Copy.intake.readsOverview] : []),
            ...(maybeCount > 0 && !aimed ? [v2Copy.intake.readsMaybe(maybeCount)] : []),
            ...(facts.focus ? [manifest.readFocus(focusName(facts.focus))] : []),
            ...(intent !== null && !v2.taglineUnread ? [descriptionManifest.readDescription] : []),
            ...(state.gameCount > 0 ? [manifest.readGames(state.gameCount)] : []),
          ]}
          lastRun={state.lastOkAt ? localDay(state.lastOkAt) : null}
          onHistory={openHistory}
        />
      )}
      <p role="status" className="sr-only">{announced}</p>
    </section>
    </VerdictOverridesProvider>
  );
}

// ── The pieces ──────────────────────────────────────────────────────────

/** "Describing in place" (STATES §3 state 2): the absent description row's own editor, with
 *  explicit Save/Cancel rather than the empty-state field's blur-to-save. */
function DescribingInPlace({
  value,
  onChange,
  onSave,
  onCancel,
  saving,
  refused,
}: {
  value: string;
  onChange: (next: string) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  refused: string | null;
}) {
  const descCopy = deckDescriptionCopy.description;
  const ref = useRef<HTMLTextAreaElement>(null);
  const { field, picker } = useTaggedField({ value, onChange, search: searchDescriptionCards, max: descCopy.maxLength, maxTags: NOTES_TAGS_MAX, field: ref, disabled: saving });
  const n = countCharacters(plainText(value));
  const over = n > descCopy.maxLength;
  // Grows with its words, as the empty state's description field does (Tag-Places a): two rows is a floor.
  useAutoGrow(ref, field.text);
  return (
    <div className="mt-[14px] flex flex-col gap-[6px]">
      <TagHelpRow htmlFor="tuning-describing-field" label={descCopy.label} infoId="tuning-describing-field-info" help={deckDescriptionCopy.notes.tagHelp} />
      <div className="relative">
        <TaggedBox onInsert={picker.insertTag} open={picker.open} count={n} max={descCopy.maxLength} warnAt={descCopy.warnAt}>
        <textarea
          ref={ref}
          id="tuning-describing-field"
          value={field.text}
          {...picker.fieldProps}
          aria-describedby="tuning-describing-field-info"
          onChange={(e) => picker.typed(e.target.value, e.target.selectionStart)}
          onKeyDown={(e) => {
            // The picker owns its keys while it is open (Escape closes the list); what is left is ours.
            if (picker.onKeyDown(e)) return;
            // Escape cancels an IME composition candidate first, same as the deck header's own
            // description editor (`use-deck-header-edit.ts`) — without this guard, Escape during
            // Japanese/Chinese/Korean input discards the whole draft instead.
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") onCancel();
          }}
          readOnly={saving}
          rows={2}
          placeholder={descCopy.placeholder}
          className="w-full resize-none overflow-hidden bg-transparent font-sans text-[16px] leading-[1.5] outline-none [@media(pointer:fine)]:md:text-[13.5px]"
          style={{ padding: "10px 12px 4px", color: "var(--fg)", minHeight: 72 }}
        />
        </TaggedBox>
        {picker.open && <CardTagList {...picker.list} />}
      </div>
      <p className="m-0 text-[12px] leading-[1.5]" style={{ color: "var(--fg-faint)" }}>{descCopy.help}</p>
      {refused ? <MutationError message={refused} /> : null}
      <div className="flex gap-[8px]">
        <button
          type="button"
          onClick={saving ? undefined : onSave}
          disabled={over}
          {...waiting(saving)}
          className="h-[36px] rounded-[7px] px-[14px] text-[12.5px] font-semibold text-[color:var(--accent-text)] [border:1px_solid_var(--accent)] disabled:cursor-default disabled:opacity-50 aria-disabled:cursor-default"
        >
          {descCopy.save}
        </button>
        <button
          type="button"
          onClick={saving ? undefined : onCancel}
          {...held(saving)}
          className="h-[36px] rounded-[7px] px-[14px] text-[12.5px] font-medium text-[color:var(--fg-muted)] [border:1px_solid_var(--border-strong)] hover:text-[color:var(--fg)] transition-colors"
        >
          {descCopy.cancel}
        </button>
      </div>
    </div>
  );
}

function Lead({ children, desktopOnly = false, wide = false }: { children: ReactNode; desktopOnly?: boolean; wide?: boolean }) {
  // Capped at 680px over a set of cards (A1); a lead over a manifest runs the panel's width.
  return (
    <p
      className={`${desktopOnly ? "hidden md:block" : ""} ${wide ? "md:max-w-[680px]" : ""} mt-[10px] text-[12.5px] leading-[1.6] md:mt-[11px] md:text-[13.5px] md:leading-[1.65]`}
      style={{ color: "var(--fg-body)" }}
    >
      {children}
    </p>
  );
}

/**
 * Whether the shown run read the deck's description and its limits, for `ReadFrom`. The run's OWN record decides where it
 * has one: a v2 run stores the limits it read (`v2.restrictions`) and whether it read a description (`hadDescription`),
 * because its own Apply moves the list, which marks the result stale though nothing it read has changed. Without that
 * record (a v10 run, a v2 run from before it), the LIVE deck values speak only over a FRESH result (review round 4): a
 * stale result was generated before the player's latest edit, and the tuning fingerprint includes both
 * (`src/lib/tuning/fingerprint.ts`). "your limits" needs a limit actually set, since an unset one filters nothing. Pure.
 */
export function runReads(state: Pick<TuningState, "stale" | "itemsValidationReport">, facts: Pick<TuningFacts, "intent" | "limits">): {
  description: boolean; limits: boolean;
} {
  const own = state.itemsValidationReport;
  const set = (l: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean }) => l.capCents !== null || l.sets.length > 0 || l.ownedOnly;
  const restrictions = own?.v2?.restrictions;
  return {
    description: own?.hadDescription ?? (!state.stale && facts.intent !== null),
    limits: restrictions ? set(restrictions) : !state.stale && set(facts.limits),
  };
}

function ReadFrom({ state, facts }: { state: TuningState; facts: TuningFacts }) {
  const reads = runReads(state, facts);
  const limitsRead = reads.limits ? [descriptionManifest.readLimits] : [];
  const descriptionRead = reads.description ? [descriptionManifest.readDescription] : [];
  // "your notes" (H35, PR 4b): the Additional notes field is never saved, so only the run's own
  // record (`validationReport.hadNotes`) can say whether it carried text — there is no LIVE
  // value to compare against. Read off `itemsValidationReport`, the report belonging to the
  // SAME run `items` came from, never `state.run`'s own: those differ after a failed retry
  // (review round 1), and `state.run`'s report would then describe an attempt that produced
  // none of what is shown.
  const notesRead = state.itemsValidationReport?.hadNotes ? [descriptionManifest.readNotes] : [];
  // Strategy focus: the RUN's own focus (its report), so a run reopened from History names what it aimed at, whatever
  // the deck's focus is now.
  const runFocus = parseFocus(state.itemsValidationReport?.focus);
  const focusRead = runFocus ? [manifest.readFocus(focusName(runFocus))] : [];
  const parts =
    state.gameCount === 0
      ? [manifest.readCards(facts.cards), manifest.readMix, manifest.readCollection, ...descriptionRead, ...limitsRead, ...notesRead, ...focusRead]
      : [
          manifest.readGames(state.gameCount),
          ...(facts.noteCount > 0 ? [manifest.readNotes(facts.noteCount)] : []),
          manifest.readCards(facts.cards),
          manifest.readMix,
          manifest.readCollection,
          ...descriptionRead,
          ...limitsRead,
          ...notesRead,
          ...focusRead,
        ];
  return (
    <p className="mt-[8px] font-mono text-[9.5px] leading-[1.5] md:mt-[9px] md:text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
      {manifest.readFrom(parts)}
      {state.gameCount === 0 ? (
        <>
          {" · "}
          <span style={{ color: "var(--fg-body)" }}>{manifest.readNoGames}</span>
        </>
      ) : null}
    </p>
  );
}

function Unchanged({ state, intent, fix }: { state: TuningState; intent: string | null; fix: TuningFacts["fix"] }) {
  const when = state.lastOkAt ? state.lastOkAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  const rows: [string, string][] = [
    [copy.unchangedReasonGamesKey, copy.unchangedReasonGames(state.gameCount, when)],
    ...(fix ? [[copy.unchangedReasonAxisKey, copy.unchangedReasonAxis(axisName(fix.key), fix.hurt, state.gameCount)] as [string, string]] : []),
    [copy.unchangedReasonIntentKey, intent === null ? copy.unchangedReasonIntentEmpty : copy.unchangedReasonIntent],
  ];
  return (
    <div data-testid="tuning-unchanged" className="md:max-w-[640px]">
      <p className="mt-[10px] text-[12.5px] leading-[1.6] md:mt-[12px] md:text-[13.5px] md:leading-[1.65]" style={{ color: "var(--fg-body)" }}>
        {copy.unchanged(when)}
      </p>
      <ul className="mt-[12px] flex flex-col gap-[6px] md:mt-[14px]">
        {rows.map(([key, value]) => (
          <li
            key={key}
            className="flex min-h-[34px] items-baseline gap-[11px] rounded-[8px] px-[12px] py-[8px]"
            style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
          >
            <span className="w-[98px] flex-none font-mono text-[10px] uppercase tracking-[0.1em]" style={{ color: "var(--fg-locked)" }}>
              {key}
            </span>
            <span className="min-w-0 flex-auto font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>{value}</span>
          </li>
        ))}
      </ul>
      <p className="mt-[12px] text-[13px] leading-[1.6]" style={{ color: "var(--fg-faint)" }}>{copy.unchangedTail}</p>
    </div>
  );
}

type FailureCopy = { tag: string; heading: string; body: string; kept: string; note: string };

/** "Kept for this deck" (H35, PR 4a): the sentence that names what actually caused an empty
 *  result — drawn in AnalysisBanner's own "note" frame (STATES §3 state 9: one sentence, no
 *  button, above the set), never `Failure`'s generic chrome (review round 3). `locked`/
 *  `lockedMany` do reach here: a run whose drops are a MIX of a locked cut and some other rule
 *  (e.g. the new `overCap`/`offSet` filters) is not all-`neverCut`, so `runTuning` classifies it
 *  `ungrounded`, not `locked_only` (pre-open review, round 0) — `locked_only`'s own established
 *  copy (F10, Hugh 2026-09-25) covers only the all-locked case and keeps its own `Failure` box. */
function refusalBody(refusal: RefusalDetail): string {
  const r = deckDescriptionCopy.refusal;
  switch (refusal.reason) {
    case "commander": return r.commander(refusal.name);
    case "locked": return r.locked(refusal.name);
    case "lockedMany": return r.lockedMany(refusal.count);
    case "overCap": return r.overCap(refusal.name, formatCents(refusal.capCents));
    case "nothingLeft": return r.nothingLeft;
  }
}

export function failureCopy(errorClass: string | null): FailureCopy {
  const f = deckTuningCopy.failure;
  switch (errorClass) {
    case "upstream_busy": return f.unavailable;
    case "timeout": return f.timeout;
    case "malformed": return f.malformed;
    case "ungrounded": return f.ungrounded;
    // F10: every suggestion cut a card the player locked. `ungrounded`'s frame, with the body and
    // the note naming the actual cause (Hugh, 2026-09-25: "log another game" does not fit it).
    case "locked_only": return { ...f.ungrounded, body: lockedCardsCopy.tuning.lockedOnlyBody, note: lockedCardsCopy.tuning.lockedOnlyNote };
    default: return f.interrupted;
  }
}

export function Failure({ failure }: { failure: FailureCopy }) {
  // Its own box (state 6, OC:807): the one --critical-fg on the surface is the tag, never the border.
  return (
    <div
      data-testid="tuning-failure"
      className="mt-[12px] rounded-[12px] px-[18px] py-[16px]"
      style={{ background: "var(--surface-sunken)", border: "1px solid var(--border)" }}
    >
      <div className="flex flex-wrap items-baseline gap-[10px]">
        <span
          className="rounded-full px-[9px] py-[3px] font-mono text-[9.5px] uppercase tracking-[0.14em]"
          style={{ color: "var(--critical-fg)", background: "color-mix(in oklab, var(--danger) 12%, transparent)" }}
        >
          {failure.tag}
        </span>
        <span className="font-display text-[17px] font-semibold" style={{ color: "var(--fg)" }}>{failure.heading}</span>
      </div>
      <p className="mt-[11px] max-w-[660px] text-[13.5px] leading-[1.6]" style={{ color: "var(--fg-body)" }}>{failure.body}</p>
      <p className="mt-[9px] font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>{failure.kept}</p>
    </div>
  );
}

// ── Pure helpers ────────────────────────────────────────────────────────

/** The deck's picks for the intake's FOCUS line, with their counts when the shell has them. */
const focusPicks = (facts: TuningFacts): readonly FocusCopies[] => facts.focusCopies ?? focusKeys(facts.focus).map((key) => ({ key, copies: null }));

/** The checklist's preview rows (never run), in manifest order. Games and notes only when there
 *  are games. `description` is always included, present or absent (H35, PR 3 — it used to drop
 *  out entirely with no description; the row now shows itself either way). `_intent` stays a
 *  parameter only for parity with `runSteps` and every call site's `readSteps(facts, intent)` —
 *  the row list itself no longer branches on it; `manifestRows`'s `known`/`countOf` still do. */
export function readSteps(facts: TuningFacts, _intent: string | null): ManifestStep[] {
  return [
    ...(facts.gameCount > 0 ? (["games", "notes"] as const) : []),
    "decklist",
    "description",
    // Strategy focus (handoff Call 2): one row, before what you own, only with a focus.
    ...(facts.focus ? (["focus"] as const) : []),
    "collection",
  ];
}

/** The checklist's rows while a run is reading — `readSteps` plus "Kept for this deck" and
 *  Additional notes, which become rows only once a run starts (STATES §3 state 4: "Limits and
 *  notes become rows"). `intent` kept as a parameter for symmetry with `readSteps`, unused here
 *  since limits/notes carry no presence check of their own.
 *
 *  Both rows are now genuinely true: `TuningDeps.run`/`pressRun` sends the typed note alongside
 *  the limits (H35, PR 4a for limits, PR 4b for notes). The disclosure shipped ahead of the
 *  wiring (PR 2's Settled precedent), and this comment used to flag that gap; it is closed. */
export function runSteps(facts: TuningFacts, intent: string | null): ManifestStep[] {
  const preview = readSteps(facts, intent);
  const i = preview.indexOf("description");
  return [...preview.slice(0, i + 1), "limits", "playerNotes", ...preview.slice(i + 1)];
}

/** The manifest's rows. `ticked` null is the never-run preview (the page's own figures, nothing
 *  ticked); a set is a run reading — every row's `count` is null while reading (no run row
 *  carries secondary text except Your games' `none logged`, drawn separately as `noGames`), and
 *  `done` is membership in `ticked`. */
export function manifestRows(
  facts: TuningFacts,
  intent: string | null,
  ticked: ReadonlySet<ManifestStep> | null,
  steps: readonly ManifestStep[],
): ManifestRow[] {
  const rows: ManifestRow[] = facts.gameCount === 0 ? [{ kind: "noGames", key: "games" }] : [];
  for (const step of steps) {
    if (ticked !== null) {
      rows.push({ kind: "read", key: step, label: labelOf(step, facts), count: null, done: ticked.has(step), ...(step === "focus" ? { accent: true as const } : {}) });
      continue;
    }
    // The preview only — the absent description gets the games row's own dashed treatment
    // (review fix), not a plain read row with a link tacked on the end.
    if (step === "description" && intent === null) {
      rows.push({
        kind: "absent",
        key: "description",
        label: descriptionManifest.description,
        caption: deckDescriptionCopy.description.rowNone,
        actionLabel: deckDescriptionCopy.description.rowOpen,
      });
      continue;
    }
    const n = known(facts, intent, step);
    rows.push({
      kind: "read",
      key: step,
      label: labelOf(step, facts),
      count: n === null ? null : countOf(step, n, facts),
      done: false,
      ...(step === "focus" ? { accent: true as const } : {}),
    });
  }
  return rows;
}

function known(facts: TuningFacts, intent: string | null, step: ManifestStep): number | null {
  switch (step) {
    case "games": return facts.gameCount;
    case "notes": return facts.noteCount;
    case "decklist": return facts.cards;
    case "description": return intent === null ? 0 : 1;
    // Worded without a figure, so the unchecked row reads the same before and after its read.
    case "collection": return 0;
    case "focus": return 1;
    // Only ever drawn while reading, where `ticked !== null` short-circuits before this runs.
    case "limits": case "playerNotes": return null;
  }
}

function labelOf(step: ManifestStep, facts: TuningFacts): string {
  switch (step) {
    case "games": return manifest.games;
    case "notes": return manifest.notes;
    case "decklist": return facts.fix === null ? manifest.listVsMix : manifest.list;
    case "description": return descriptionManifest.description;
    case "limits": return descriptionManifest.limits;
    case "playerNotes": return descriptionManifest.notes;
    case "collection": return manifest.collection;
    case "focus": return manifest.focus;
  }
}

function countOf(step: ManifestStep, n: number, facts: TuningFacts): string {
  switch (step) {
    case "games": return facts.fix === null && facts.marked === 0 ? manifest.gamesUnmarked(n) : manifest.gamesCount(n);
    case "notes": return manifest.notesCount(n, facts.gameCount);
    case "decklist": return manifest.listCount(n);
    // `n` is never 0 here — the absent case is handled by `manifestRows`'s own "absent" row,
    // above, before `countOf` is ever reached for this step.
    case "description": return descriptionManifest.descriptionCount;
    case "collection": return manifest.collectionCount;
    case "focus": return facts.focus ? focusName(facts.focus) : "";
    // Only ever drawn while reading, where `countOf` is never called for them.
    case "limits": case "playerNotes": return "";
  }
}

function axisName(key: string): string {
  const label = axisCopy[key as keyof typeof axisCopy]?.label ?? key;
  return label.toLowerCase();
}

function cap(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** The same normalization `saveIntent` applies server-side (trimmed, blank mapped to null) —
 *  so an optimistic local value can be compared against the revalidated `facts.intent` for
 *  equality, rather than never matching over whitespace or an explicit clear (review round 2). */
function normalizeIntent(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** History B and C's head (`.pastm`): `‹ History` (44px at every width), then the run's date, the version it read and its
 *  tier. The date is the day alone, as the boards draw it. */
function PastMeta({ past, version }: { past: { at: string; tier: keyof typeof tuningHubCopy.history.tier; back: () => void }; version: number | null }) {
  const h = tuningHubCopy.history;
  const date = historyDay(past.at);
  const tier = h.tier[past.tier];
  return (
    <div data-sc-past-meta="" className="mb-[16px] flex flex-wrap items-center gap-[10px]">
      <button type="button" data-sc-past-back="" onClick={past.back} className="flex h-[44px] items-center text-[13px] font-medium text-[var(--fg-muted)]">
        {h.back}
      </button>
      <span className="font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
        {version === null ? h.pastMetaNoVersion(date, tier) : h.pastMeta(date, version, tier)}
      </span>
    </div>
  );
}
