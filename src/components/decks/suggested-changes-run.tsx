"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { Fragment, useEffect, useId, useState, type ReactNode } from "react";
import { CopyLines } from "../copy-lines";

import type { ApplySetActionResult } from "../../app/decks/tuning-v2-actions";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { BRACKET_NAMES } from "../../lib/copy/deck-analysis";
import { DECK_GROUPING_ARIA, DECK_GROUPING_KEY, DECK_GROUPING_LABELS, isRunGrouping } from "../../lib/copy/deck-sort";
import { deckTuningCopy } from "../../lib/copy/deck-tuning";
import { tuningHubCopy } from "../../lib/copy/tuning-hub";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { suggestedChangesV2Copy } from "../../lib/copy/suggested-changes-v2";
import type { DeckClaim } from "../../lib/decks/availability";
import { pullSourceChoices } from "../../lib/decks/draft-shape";
import type { SourceDeckFigure } from "../../lib/decks/read";
import { formatCapCents } from "../../lib/decks/price";
import type { MixRole } from "../../lib/decks/mix";
import type { Bracket } from "../../lib/profile/types";
import { heldInOtherDecks } from "../../lib/tuning/limits";
import type { LineItem, TuningLive, V2Ask } from "../../lib/tuning/state";
import type { ValidationReport } from "../../lib/tuning/validate";
import type { V2WhyPart } from "../../lib/tuning/v2/why";
import { askFor, MIN_COUNT } from "../../lib/tuning/v2/count";
import { usualFor } from "../../lib/tuning/v2/intake";
import {
  bracketOutcome, cutAskOf, groupLines, groupsAt, inImpactOrder, isOpen, needsSetRead, pickCap, shortFacts, shortOfAsk, tally, whyAt,
  type BracketOutcome, type Grouping, type ShortFacts,
} from "../../lib/tuning/v2/results";
import type { SetMove } from "../../lib/tuning/v2/set-move";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { useStoredView } from "../ui/use-stored-view";
import { MutationError } from "../ui/mutation-error";
import { SuggestedChangesConfirm } from "./suggested-changes-confirm";
import { DriftLine, leadSentence, LINK, NOTICE_BOX, noticeStyle } from "./suggested-changes-intake";
import { CardName } from "./synopsis-text";
import { CardSet } from "../cards/card-detail-context";
import { ImpactOrder } from "./impact-order";
import { SuggestedChangesPickLine } from "./suggested-changes-pick-line";
import { useDeckMaybe } from "./deck-maybe-handle";
import { historyDay } from "./tuning-history-day";
import { DeckRefusalToast } from "./token-refusal-toast";
import type { RunFigures } from "../../lib/decks/builder-figures";
import { SteadyLabel } from "../ui/steady-label";
import { ToolDone } from "./tool-done";
import { MarkKey } from "./mark-key";
import { MaybeMark } from "./maybe-mark";
import { factComboEntries } from "./mark-key-entries";
import { cardMarkCopy } from "../../lib/copy/card-mark";

const sc = suggestedChangesV2Copy;

/** Suggested changes v2's apply, undo and pick (`tuning-v2-actions.ts`), injectable for tests. */
export type SuggestionSetActions = {
  /** `pulls`: the confirmation's staged pulls (Small items 4, item 2), passed only when there are any. */
  apply: (runId: string, addIds: string[], cutIds: string[], actionId: string, pulls?: { itemId: string; sourceDeckId: string }[]) => Promise<ApplySetActionResult>;
  undo: (applySet: string) => Promise<ApplySetActionResult>;
  pick: (itemId: string, picked: boolean) => Promise<{ ok: boolean }>;
  /** The brackets the deck would permit with these picks applied, for a set the lines' own flags cannot settle, and `move`
   *  when a Keep set leaves its bracket. */
  setBracket?: (runId: string, addIds: string[], cutIds: string[]) => Promise<{ permits: number[]; move?: SetMove | null } | null>;
  /** The source picker's "→ N cards" per `${deckId}:${oracleId}` (`loadSourceDeckFigures`), for the confirmation's Pull. */
  sourceFigures?: (pairs: { deckId: string; oracleId: string }[]) => Promise<[string, SourceDeckFigure][]>;
};

/** Another flow's press in the bar (`press` on `SuggestedChangesRun`). */
export type SuggestedChangesPress = {
  /** The press's words for `n` swaps: the picked adds (the larger side while the counts differ, the cap with none picked). */
  label: (n: number) => string;
  /** The picked lines' ids, each side in the lists' order. */
  onPress: (addIds: string[], cutIds: string[]) => void;
  pending?: boolean;
  off?: boolean;
  /** Why the press is off, said under the bar's line. */
  note?: string | null;
};

/** How long the picks rest before the bar asks the server for the set's bracket (a profile build per ask). */
const SET_BRACKET_DEBOUNCE_MS = 400;

/** What the grouping heads read off the deck page: defined beside the function that builds it (`runFiguresOf`). */
export type { RunFigures };

/** How long a line that just landed carries its `new` mark (Wait B: "for a beat"). */
export const NEW_MARK_MS = 2500;
/** The wait's two notes (Wait C and D). */
export const SLOW_NOTE_MS = 45_000;
export const SLOWER_NOTE_MS = 120_000;

/**
 * One Suggested changes v2 run, being made or made (plan 2026-10-27, UI PR 6; README items 3 to 6). While `live` is set
 * it is the wait: the clock and its notes, each list filling in arrival order with a `new` mark for a beat, and Apply
 * held until both lists are in. Once made it is the results: one list per side (a phone switches halves), one Pick per
 * row capped at N a side, most impactful first (a run from before that order groups from N = 4 under the deck page's own
 * By type · By role), and the pinned bar with the
 * tally, the one Apply (through a confirmation) and the one Undo for the set. Picks are saved as they are made
 * (`pick`), so they survive leaving, a return and an Undo.
 */
export function SuggestedChangesRun({
  runId, ask, lines: readLines, live, startedAt, report, permits, listKey = "", declared = null, newestPriceAsOf, figures, drift, finishedHere = false,
  readFrom, actions, onChanged, onAnnounce, onNewRun, readOnly = false, groupingInMemory = false, credits = null, past = null, deckId,
  press = null, youAsked = true, demo = false, strongestFirst = false,
}: {
  runId: string;
  /** The run's deck, for the confirmation's Pull (Small items 4, item 2). */
  deckId?: string;
  ask: V2Ask | null;
  lines: readonly LineItem[];
  /** The run is still being made: the wait. */
  live: TuningLive | null;
  startedAt: Date | null;
  /** The finished run's own report: its short reasons, its charge, a failed cut call. */
  report: ValidationReport | null;
  permits: readonly Bracket[];
  /** The deck's list: a card in or out makes the set read ask again, even where the deck's own bracket did not move. */
  listKey?: string;
  /** The bracket the player declared for the deck, or null with none: the outcome names it while the permits hold it. */
  declared?: Bracket | null;
  newestPriceAsOf: Date | null;
  figures: RunFigures;
  /** The deck is off 99: Apply is held with the intake's drift line and its link. */
  drift: { at: number; over: number; onTopOff?: () => void; onProposedCuts?: () => void } | null;
  /** The run finished while this visit watched it: the wait's last word (Wait E) is said once. */
  finishedHere?: boolean;
  readFrom?: ReactNode;
  actions: SuggestionSetActions;
  /** Re-read the panel; resolves once it has. */
  onChanged: () => Promise<unknown>;
  onAnnounce: (text: string) => void;
  onNewRun: () => void;
  readOnly?: boolean;
  /** The landing demo: the Group switch holds its choice for the visit and saves nothing. */
  groupingInMemory?: boolean;
  /** A run History reopened (History B and C): its day (`Oct 26`), and `stale` when a newer version is committed (then
   *  `readOnly` too). Its note leads, You asked sits beside the lead on desktop, and the lead says when it was applied.
   *  `moved`: how many cards the list has changed by since the run read it, for History C's note; null when that cannot
   *  be said, and the note reads uncounted. */
  past?: { date: string; stale: boolean; version?: number | null; moved?: number | null } | null;
  /** The reader's free credits now (`freeCount` of the allowance): a refunded short run says how many are left. */
  credits?: { left: number; total: number } | null;
  /** Another flow's own press in the bar's Apply place (Precon Upgrade fresh start R2, call 11): its words for the picked
   *  count, and what it does with the picked line ids. Given, the bar never opens this component's confirmation or applies
   *  the set itself, on or off. `off` holds it with `note` said in the bar (a run over an old list, a refused apply);
   *  `pending` holds it while the press is in flight. */
  press?: SuggestedChangesPress | null;
  /** Draws the You asked box. Precon Upgrade leaves it out: the run's facts already say what it was for (call 11). */
  youAsked?: boolean;
  /** The landing demo (A5b): no Apply place, the lead keeps only its first sentence, and the bar says a line only to warn. */
  demo?: boolean;
  /** The run put each list in the order of what a card would do for the deck (`TuningState.itemsStrongestFirst`): the lists
   *  say so and are drawn in it, with no grouping. */
  strongestFirst?: boolean;
}) {
  const n = ask?.requestedCount ?? MIN_COUNT;
  const waiting = live !== null;
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  // Each row's latest pick save, by count: a mutable map kept for the component's life (read only in `toggle`).
  const [pickRev] = useState(() => new Map<string, number>());
  const [pickError, setPickError] = useState<string | null>(null);
  const [setRead, setSetRead] = useState<{ key: string; permits: number[]; move: SetMove | null } | null>(null);
  // The set whose read failed: the confirmation stops waiting on it.
  const [readFailed, setReadFailed] = useState<string | null>(null);
  // What the set read was made against: the deck's reading, its list and every line's state. An Apply, an Undo or a refreshed deck
  // changes it, and a read made before then never speaks for the picks after.
  const deckStamp = `${permits.join(",")}#${listKey}#${readLines.map((l) => `${l.id}:${l.verdict}:${l.applySet ?? ""}`).join(",")}`;
  const [half, setHalf] = useState<"add" | "cut">("add");
  const [stored, setGrouping] = useStoredView(DECK_GROUPING_KEY, isRunGrouping, undefined, groupingInMemory);
  const grouping: Grouping = stored ?? "type";
  const [confirming, setConfirming] = useState(false);
  // The confirmation's staged pulls, by addition id (Small items 4, item 2): which deck each held copy leaves on Apply.
  // Held across closing the confirmation, and sent only for an addition still picked.
  const [staged, setStaged] = useState<ReadonlyMap<string, DeckClaim>>(() => new Map());
  const ownedFromOtherDecks = ask?.restrictions?.ownedOnly === true && ask.restrictions.otherDecks === true;
  // The picker's "→ N cards" for the held additions' sources, read once the confirmation opens (as Review changes reads
  // them with its page); absent until then, and on a failed read, when the picker draws no figure.
  const [pullFigures, setPullFigures] = useState<{ key: string; map: Map<string, SourceDeckFigure> } | null>(null);
  // Each opening of the confirmation reads the figures afresh (a source's size moves between openings); the count is
  // part of the read's key, and an opening clears the last read's figures until its own arrives.
  const [opened, setOpened] = useState(0);
  const [busy, setBusy] = useState<"apply" | "undo" | null>(null);
  // A key per refused Apply, so a second refusal arrives as a newer alert with its own toast window (small items 3, item 8).
  const [failed, setFailed] = useState<number | null>(null);
  // The toast's detail line: a refused pull's own reason (`pullInTx`'s words), else the shipped retry line.
  const [failedDetail, setFailedDetail] = useState<string>(sc.applyFailed.detail);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [undone, setUndone] = useState<number | null>(null);
  const [lastSet, setLastSet] = useState<string | null>(null);
  // The wait's start, kept past the finish: the panel stops passing it once the run is made, and Wait E's clock stays.
  const [clockFrom, setClockFrom] = useState<Date | null>(startedAt);
  if (startedAt && startedAt.getTime() !== clockFrom?.getTime()) setClockFrom(startedAt);

  // What this visit's Apply and Undo wrote, held over the read until a read agrees: a follow-up read that fails must not
  // put the applied rows back as pending (Apply again, no Undo) or leave an undone set offering its spent Undo.
  // An Undo also gives its rows back their eligibility: the read after the Apply drew them as no longer applying.
  type Written = Pick<LineItem, "verdict" | "applySet"> & Partial<Pick<LineItem, "applies" | "inDeck" | "verdictAt">>;
  const [written, setWritten] = useState<ReadonlyMap<string, Written>>(() => new Map());
  const caught = [...written].filter(([id, w]) => {
    const l = readLines.find((x) => x.id === id);
    return !l || (l.verdict === w.verdict && (l.applySet ?? null) === w.applySet);
  });
  if (caught.length > 0) {
    const next = new Map(written);
    for (const [id] of caught) next.delete(id);
    setWritten(next);
  }
  const lines = written.size === 0 ? readLines : readLines.map((l) => (written.has(l.id) ? { ...l, ...written.get(l.id)! } : l));

  // Each line that lands after the first draw carries `new` for a beat (Wait B). Adjusted during render, so the mark is
  // on the very draw that shows the line.
  const ids = lines.map((l) => l.id);
  const [known, setKnown] = useState<ReadonlySet<string>>(() => new Set(ids));
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const arrivals = ids.filter((id) => !known.has(id));
  if (arrivals.length > 0) {
    setKnown(new Set([...known, ...arrivals]));
    setFresh(new Set([...fresh, ...arrivals]));
  }
  useEffect(() => {
    if (fresh.size === 0) return;
    const t = setTimeout(() => setFresh(new Set()), NEW_MARK_MS);
    return () => clearTimeout(t);
  }, [fresh]);

  // Only an open line counts as picked: a saved pick the deck has moved past (its cut locked since) is not sent, so the
  // tally, the confirmation and Apply hold to what the server can make (`planPicks`, then `planSwap`).
  // A line sent to the Maybeboard is read off the box itself (it survives a re-read), and is no pick: it counts toward
  // neither the tally nor Apply, so a sent card is never applied.
  const maybe = useDeckMaybe();
  // An addition the run found there was never sent from here: it stays a line to pick, marked with where it came from.
  const maybeIds = (live ?? report?.v2)?.maybeIds;
  const maybeRead = maybeIds ?? [];
  // Read and empty, never merely unread (`undefined`), and said only to a request that asked for it.
  const emptyMaybe = maybeIds?.length === 0 && /\bmaybe[\s-]?board/i.test(ask?.request ?? "");
  const fromMaybe = (l: LineItem) => l.side === "add" && maybeRead.includes(l.cardOracleId);
  const isSent = (l: LineItem) => maybe !== null && !readOnly && l.verdict === "pending" && !fromMaybe(l) && maybe.holds(l.cardOracleId);
  const isPicked = (l: LineItem) => isOpen(l) && !isSent(l) && (overrides.get(l.id) ?? l.picked ?? false);
  const adds = lines.filter((l) => l.side === "add");
  const cuts = lines.filter((l) => l.side === "cut");
  const cap = pickCap(n, lines, !waiting);
  // Why these cards (handoff overview_stages §2): from N = 6 the box and each list's line hold their place while the run
  // streams, then fill from the stored report once both lists are in. A run with none stored (an older run, or one whose
  // lead failed its checks) draws no box, and a side whose line failed draws no line.
  const whyHeld = waiting && whyAt(n);
  const why = waiting ? null : report?.v2?.why ?? null;
  const whyArt = new Map(lines.map((l) => [l.cardOracleId, l.cardImageUri]));
  const pickedAdds = adds.filter(isPicked);
  // Every choosable source of every held addition coming in, while the confirmation is open: the picker's figures.
  const figurePairs = confirming && ownedFromOtherDecks
    ? pickedAdds.filter((l) => heldInOtherDecks(l, true)).flatMap((l) => pullSourceChoices(l.availability ?? undefined)
      .filter((c) => !c.commander && !c.locked)
      .map((c) => `${c.id}:${l.cardOracleId}`)).join(",")
    : "";
  const figureKey = figurePairs === "" ? "" : `${opened}|${figurePairs}`;
  useEffect(() => {
    const read = actions.sourceFigures;
    if (!read || figureKey === "" || pullFigures?.key === figureKey) return;
    let live = true;
    const pairs = figurePairs.split(",").map((k) => {
      const [deckId, oracleId] = k.split(":");
      return { deckId, oracleId };
    });
    read(pairs).then((entries) => { if (live) setPullFigures({ key: figureKey, map: new Map(entries) }); }, () => undefined);
    return () => { live = false; };
  }, [figureKey, figurePairs, actions.sourceFigures, pullFigures?.key]);
  const pickedCuts = cuts.filter(isPicked);
  const t = tally([...pickedAdds, ...pickedCuts]);
  // A set the lines' own figures cannot settle (`needsSetRead`): the bar's claim waits on the server's read of the whole set (follow-up b).
  const setKey = needsSetRead(ask?.bracket ?? null, [...pickedAdds, ...pickedCuts])
    ? `${pickedAdds.map((l) => l.id).join(",")}|${pickedCuts.map((l) => l.id).join(",")}|${deckStamp}` : null;
  useEffect(() => {
    const read = actions.setBracket;
    // Not while the run streams: the waiting bar draws no outcome, and each arriving line would move the stamp.
    if (setKey === null || waiting || !read || setRead?.key === setKey) return;
    let live = true;
    const [a, c] = setKey.split("|").slice(0, 2).map((s) => (s === "" ? [] : s.split(",")));
    const timer = setTimeout(() => {
      read(runId, a, c).then((r) => {
        if (!live) return;
        if (r) setSetRead({ key: setKey, permits: r.permits, move: r.move ?? null });
        else setReadFailed(setKey);
      }, () => { if (live) setReadFailed(setKey); });
    }, SET_BRACKET_DEBOUNCE_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [setKey, waiting, runId, actions.setBracket, setRead?.key]);
  // The player named a bracket and this set's own is still being read: the confirmation holds its Apply until it can warn.
  const checking = !!ask?.bracket && setKey !== null && !waiting && !!actions.setBracket && setRead?.key !== setKey && readFailed !== setKey;
  const outcome = bracketOutcome(
    permits, ask?.bracket ?? null, [...pickedAdds, ...pickedCuts], setRead && setRead.key === setKey ? setRead.permits : null, declared,
  );

  // Keep's warning (`design_handoff_the99_keep_bracket_warning`): said only on the server's read of the whole set.
  const move = ask?.bracket?.choice === "keep" && setRead && setRead.key === setKey ? setRead.move : null;
  const moved = move ? movedWords(ask!.bracket!, move, [...pickedAdds, ...pickedCuts], lines.filter((l) => isOpen(l) && !isSent(l) && !isPicked(l))) : null;

  // The applied sets, each its own Undo (spec §7a); the bar offers the one this visit applied, else the one found.
  const sets = new Map<string, LineItem[]>();
  for (const l of lines) {
    if (l.verdict === "accepted" && l.applySet) sets.set(l.applySet, [...(sets.get(l.applySet) ?? []), l]);
  }
  const undoTarget = lastSet && sets.has(lastSet) ? lastSet : sets.keys().next().value ?? null;
  const appliedSet = undoTarget ? sets.get(undoTarget)! : null;

  const short = waiting ? null : shortFacts(n, lines, report);
  const ofAsk = !waiting && finishedHere && short === null ? shortOfAsk(n, lines, report) : null;

  async function toggle(l: LineItem) {
    if (readOnly || l.verdict !== "pending") return;
    const was = isPicked(l);
    const side = l.side === "add" ? pickedAdds : pickedCuts;
    if (!was && (side.length >= cap || !l.applies)) return;
    setOverrides((m) => new Map(m).set(l.id, !was));
    setPickError(null);
    // Only a row's latest save may roll it back: Pick, unpick, Pick with the first save failing last must not undo the
    // newer choice the server holds (review round 2).
    const mine = (pickRev.get(l.id) ?? 0) + 1;
    pickRev.set(l.id, mine);
    const r = await actions.pick(l.id, !was).catch((e) => { captureClientError("suggested.pick", e); return { ok: false }; });
    if (!r.ok && pickRev.get(l.id) === mine) {
      setOverrides((m) => new Map(m).set(l.id, was));
      setPickError(sc.run.pickRefused);
    }
  }

  async function apply() {
    if (busy) return;
    setBusy("apply");
    // The set id is the Undo's handle: the bar offers this visit's latest set, not the first one found.
    const setId = crypto.randomUUID();
    const pulls = pickedAdds.flatMap((l) => {
      const claim = staged.get(l.id);
      return claim && heldInOtherDecks(l, ownedFromOtherDecks) ? [{ itemId: l.id, sourceDeckId: claim.id }] : [];
    });
    const r = await actions
      .apply(runId, pickedAdds.map((l) => l.id), pickedCuts.map((l) => l.id), setId, ...(pulls.length > 0 ? [pulls] : []))
      .catch((e): ApplySetActionResult => { captureClientError("suggested.apply", e); return { ok: false, message: deckTuningCopy.lists.applyRefused }; });
    setConfirming(false);
    if (!r.ok) {
      setBusy(null);
      const refusal = r.refusal;
      if (refusal?.kind === "pull") {
        // A refused pull names why (a commander, a lock, another deck's claim), and that pull is unstaged: kept, it would
        // refuse every retry. Apply again adds the card without pulling it; the player can stage another deck.
        setFailedDetail(refusal.message || sc.applyFailed.detail);
        setStaged((m) => {
          const next = new Map(m);
          next.delete(refusal.itemId);
          return next;
        });
      } else {
        setFailedDetail(sc.applyFailed.detail);
      }
      setFailed((n) => (n ?? 0) + 1);
      onAnnounce(sc.applyFailed.title);
      return;
    }
    // A set id applied then undone answers ok with no lines: nothing was written, so it is not a set to undo.
    if (r.itemIds.length > 0) {
      // Its answer time too, so a failed follow-up read still says the set was applied today, not on the run's day.
      const verdictAt = new Date().toISOString();
      setWritten((m) => new Map([...m, ...r.itemIds.map((id) => [id, { verdict: "accepted" as const, applySet: setId, verdictAt }] as const)]));
      setLastSet(setId);
      setUndone(null);
      setStaged(new Map());
      onAnnounce(sc.run.appliedLead(pickedAdds.length, lines.filter(isOpen).length - r.itemIds.length));
    }
    await onChanged();
    setBusy(null);
  }

  async function undo() {
    if (busy || !undoTarget) return;
    setBusy("undo");
    setUndoError(null);
    const r = await actions.undo(undoTarget)
      .catch((e): ApplySetActionResult => { captureClientError("suggested.undo", e); return { ok: false, message: deckTuningCopy.lists.undoRefused }; });
    if (!r.ok) {
      setBusy(null);
      setUndoError(r.message);
      return;
    }
    if (r.itemIds.length > 0) {
      // The undone swap is makeable again: an addition's card is out of the deck (a basic stays as it was), a cut's is in.
      const undoneFacts = (id: string): Written => {
        const l = lines.find((x) => x.id === id);
        const inDeck = !l || l.side === "cut" || (l.inDeck && l.cardTypeLine.includes("Basic"));
        return { verdict: "pending", applySet: null, applies: true, inDeck };
      };
      setWritten((m) => new Map([...m, ...r.itemIds.map((id) => [id, undoneFacts(id)] as const)]));
      setUndone(r.itemIds.length);
      onAnnounce(sc.undone(r.itemIds.length));
    }
    await onChanged();
    setBusy(null);
  }

  const sideIn = (side: "add" | "cut") => !waiting || (side === "add" ? live.in.add : live.in.cut);
  // A side groups once it is all in, never while it is arriving (Wait B), and only from N = 4.
  const grouped = (side: "add" | "cut") => !strongestFirst && groupsAt(n) && sideIn(side);
  // The switch draws once the run is in, never while it streams (Wait A to E draw none).
  const showGroupSwitch = !strongestFirst && groupsAt(n) && !waiting;
  const chip = (side: "add" | "cut") => {
    const k = (side === "add" ? pickedAdds : pickedCuts).length;
    const applied = appliedSet ? appliedSet.filter((l) => l.side === side).length : 0;
    return k === 0 && applied > 0 ? { text: sc.results.applied(applied), full: true } : { text: sc.results.chosen(k), full: k > 0 && k >= cap };
  };
  // What a side had applied, any set: a stale run's chip says it in quiet ink (History C, `2 applied`).
  const appliedOn = (side: "add" | "cut") => lines.filter((l) => l.side === side && l.verdict === "accepted").length;

  const column = (side: "add" | "cut") => {
    const rows = side === "add" ? adds : cuts;
    const title = side === "add" ? sc.results.additions : sc.results.cuts;
    const c = chip(side);
    const started = side === "add" || !waiting || live.phase === "cuts" || rows.length > 0;
    const askedOf = side === "add" ? (ask?.toward ? n : askFor(n)) : cutAskOf(n, (waiting ? live.cutAsk : report?.v2?.cutAsk) ?? (ask?.toward ? n : undefined));
    // The lines in the order they are DRAWN (grouped, a group at a time): card details pages through this order.
    const groups = started && grouped(side) ? groupLines(rows, grouping, figures, isPicked) : null;
    const drawn = groups ? groups.flatMap((g) => g.lines) : rows;
    const line = (l: LineItem) => (
      <li key={l.id}>
        <SuggestedChangesPickLine
          item={l}
          siblings={drawn}
          permits={permits}
          newestPriceAsOf={newestPriceAsOf}
          picked={isPicked(l)}
          off={readOnly || !l.applies || (side === "add" ? pickedAdds : pickedCuts).length >= cap}
          onToggle={() => void toggle(l)}
          ownedFromOtherDecks={ownedFromOtherDecks}
          fresh={fresh.has(l.id)}
          aim={ask?.bracket ?? null}
          readOnly={readOnly}
          ownFlag={press === null && ask?.bracket?.choice === "keep"}
          fromMaybe={fromMaybe(l)}
          onMaybe={fromMaybe(l) && (maybe?.holds(l.cardOracleId) ?? false)}
          sent={isSent(l)}
          onSend={maybe && !waiting ? () => maybe.send({ oracleId: l.cardOracleId, name: l.cardName }, side) : undefined}
          onUnsend={maybe ? () => (side === "add" ? maybe.unpark({ oracleId: l.cardOracleId, name: l.cardName }) : maybe.restore({ oracleId: l.cardOracleId, name: l.cardName })) : undefined}
        />
      </li>
    );
    return (
      <section
        key={side}
        aria-label={title}
        data-sc-side={side}
        className={`${half === side ? "flex" : "hidden"} min-w-0 flex-col gap-[8px] md:flex`}
      >
        {/* Sticky as the board draws `.lch`; opaque on the panel's surface, as History's sticky head is, so rows never show through. */}
        <div className="sticky top-0 z-[1] flex min-h-[32px] flex-wrap items-center gap-x-[10px] gap-y-[2px]" style={{ background: "var(--surface-sunken)" }}>
          <h3 className="m-0 flex items-baseline gap-[7px] text-[14px] font-semibold" style={{ color: "var(--fg)" }}>
            {title}
            <span className="font-mono text-[11px] font-normal" style={{ color: "var(--fg-faint)" }}>
              {sideIn(side) ? rows.length : sc.run.soFar(rows.length)}
            </span>
          </h3>
          {strongestFirst && sideIn(side) && inImpactOrder(side, rows, Boolean(ask?.toward)) ? <ImpactOrder /> : null}
          {readOnly ? (appliedOn(side) > 0 ? (
            <span
              data-sc-chip={side}
              className="ml-auto inline-flex h-[26px] items-center whitespace-nowrap rounded-full px-[10px] font-mono text-[11px]"
              style={{ color: "var(--fg-muted)", border: "1px solid var(--border-strong)" }}
            >
              {sc.results.applied(appliedOn(side))}
            </span>
          ) : null) : (
            <span
              data-sc-chip={side}
              data-sc-chip-full={c.full || undefined}
              className="ml-auto inline-flex h-[26px] items-center whitespace-nowrap rounded-full px-[10px] font-mono text-[11px]"
              style={{
                color: c.full ? "var(--success)" : "var(--fg-muted)",
                border: `1px solid ${c.full ? "color-mix(in oklab, var(--success) 50%, transparent)" : "var(--border-strong)"}`,
              }}
            >
              <LeadCount text={c.text} color={c.full ? "var(--success)" : "var(--fg)"} />
            </span>
          )}
        </div>
        {whyHeld ? <WhySideLine side={side} parts={null} art={whyArt} list={drawn} /> : why?.[side] ? <WhySideLine side={side} parts={why[side]} art={whyArt} list={drawn} /> : null}
        {!started ? null : groups ? (
          groups.map((g, gi) => (
            <div key={g.key} data-sc-group={g.key} className={`flex flex-col gap-[8px] ${gi > 0 ? "mt-[4px]" : ""}`}>
              <h4
                className="m-0 flex flex-wrap items-baseline gap-x-[8px] px-[2px] pb-[2px] pt-[8px] font-mono text-[10.5px]"
                style={{ color: "var(--fg-faint)", borderTop: gi > 0 ? "1px solid var(--border)" : undefined }}
              >
                <span className="font-sans text-[12.5px] font-semibold" style={{ color: "var(--fg-body)" }}>
                  {grouping === "type" ? g.key : addPanelCopy.shelf.labels[g.key as MixRole | "other"]}
                </span>
                <span>
                  {g.lines.length}
                  {g.have !== null ? ` · ${grouping === "type" || g.target === null ? sc.results.typeHead(g.have) : sc.results.roleHead(g.have, g.target)}` : null}
                  {g.withPicks !== null ? <> · <span style={{ color: "var(--accent-text)" }}>{sc.results.withPicks(g.withPicks)}</span></> : null}
                </span>
              </h4>
              <ul className="m-0 flex list-none flex-col gap-[8px] p-0">{g.lines.map(line)}</ul>
            </div>
          ))
        ) : (
          <ul className="m-0 flex list-none flex-col gap-[8px] p-0">{rows.map(line)}</ul>
        )}
        {/* The end line stays through the wait, and on a run that finished short in front of the reader (Wait E). */}
        {waiting || ofAsk !== null ? (() => {
          const state = !started ? "wait" : sideIn(side) ? "in" : "more";
          return (
            <p
              data-sc-end={side}
              data-sc-end-state={state}
              className="m-0 flex min-h-[52px] flex-wrap items-center gap-[10px] rounded-[9px] px-[12px] py-[8px] text-[12.5px]"
              style={{
                border: state === "wait" ? "1px dotted var(--border-strong)" : state === "in" ? "1px solid var(--border)" : "1px dashed var(--border-strong)",
                color: state === "more" ? "var(--fg-muted)" : "var(--fg-faint)",
              }}
            >
              <span
                aria-hidden
                className="size-[8px] flex-none rounded-full"
                style={state === "more"
                  ? { background: "var(--accent)", boxShadow: "0 0 0 4px color-mix(in oklab, var(--accent) 22%, transparent)" }
                  : { background: state === "in" ? "var(--success)" : "var(--fg-locked)" }}
              />
              {state === "wait" ? sc.wait.cutsNext : state === "in"
                ? `${sc.wait.allIn(rows.length)}${grouped(side) && grouping === "type" ? sc.wait.groupedNow : ""}`
                : sc.wait.stillFinding}
              {state === "wait" ? null : (
                <span className="ml-auto font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
                  {state === "in" ? sc.wait.askedFor(askedOf) : sc.wait.soFarAsked(rows.length, askedOf)}
                </span>
              )}
            </p>
          );
        })() : null}
      </section>
    );
  };

  // A set fits the cap the server holds it to (`planPicks`): picks an Undo gave back can sit beside newer ones past it.
  const overCap = t.adds > cap || t.cuts > cap;
  // A failed cut call shows no cuts, so none can be applied, even one picked while the cuts were still arriving.
  const applyOn = !waiting && !readOnly && t.equal && t.adds > 0 && !overCap && short?.kind !== "noCuts" && drift === null && busy === null
    && !press?.off && !press?.pending;
  const bracketText = (o: BracketOutcome | null) =>
    o === null ? null : o.kind === "reached"
      ? sc.bar.bracketReached(o.from, o.to, BRACKET_NAMES[o.to as Bracket])
      : sc.bar.bracketStays(o.kind === "stays" ? o.bracket : o.from, BRACKET_NAMES[(o.kind === "stays" ? o.bracket : o.from) as Bracket]);
  const appliedBar = appliedSet !== null && t.adds === 0 && t.cuts === 0 && !waiting;
  const shown = appliedBar ? tally(appliedSet!) : t;
  let meta: ReactNode;
  // Null on an equal set with nothing to warn of: the tally and the press say it.
  let sentence: string | null;
  let warn = false;
  // A phone gives the bar one row (Hugh, 2026-12-23): the tally and a short line beside the press. `phone` is that line,
  // and the confirmation says a bracket warning in two short lines (`confirmWarn`). Upgrade's bar keeps the sentence,
  // which carries its credit note.
  let phone: ReactNode = null;
  let confirmWarn: { what: string; fix: string; apply?: string } | null = null;
  const slim = press === null && !demo;
  if (waiting) {
    meta = sc.wait.stillFindingTally;
    sentence = sc.wait.applyWaits;
    phone = meta;
  } else if (appliedBar) {
    meta = sc.bar.applied;
    sentence = sc.bar.appliedLine;
  } else if (t.adds === 0 && t.cuts === 0) {
    meta = null;
    sentence = sc.bar.empty;
    phone = sc.bar.phoneEmpty;
  } else if (overCap) {
    meta = null;
    sentence = sc.bar.none(cap);
    warn = true;
    phone = sc.bar.phoneNone(cap);
  } else if (!t.equal) {
    const more = Math.abs(t.adds - t.cuts);
    meta = sc.bar.wouldGo(t.total);
    const side = t.adds > t.cuts ? sc.barSide.cut(more) : sc.barSide.add(more);
    sentence = sc.bar.unequal(t.adds, t.cuts, more, side);
    phone = sc.bar.phoneUnequal(more, side);
    warn = true;
  } else {
    // A reached aim's figure is drawn in its bracket's ink (Results-20 A: "bracket 2 → **3 · Upgraded**, as asked").
    const reached = outcome?.kind === "reached" ? outcome : null;
    phone = reached
      ? <Emph text={bracketText(reached)!} part={`${reached.to} · ${BRACKET_NAMES[reached.to as Bracket]}`} color={`var(--bracket-${reached.to})`} />
      : bracketText(outcome) ?? sc.bar.stays;
    meta = reached ? (
      <>
        <span>{sc.bar.stays}</span>{" · "}
        <Emph text={bracketText(reached)!} part={`${reached.to} · ${BRACKET_NAMES[reached.to as Bracket]}`} color={`var(--bracket-${reached.to})`} />
      </>
    ) : <CopyLines lines={[sc.bar.stays, bracketText(outcome)]} sep=" · " />;
    if (moved) {
      meta = (
        <>
          <span>{sc.bar.stays}</span>{" · "}
          <Emph text={moved.meta} part={moved.part} color={`var(--bracket-${moved.to})`} />
        </>
      );
      sentence = moved.sentence;
      warn = true;
      phone = <Emph text={moved.meta} part={moved.part} color={`var(--bracket-${moved.to})`} />;
      confirmWarn = { what: moved.what, fix: moved.fix, apply: sc.confirm.applyMove(moved.to) };
    } else if (outcome?.kind === "missed") {
      const name = BRACKET_NAMES[outcome.aim.target as Bracket];
      sentence = outcome.aim.choice === "up"
        ? sc.bar.bracketMissed(outcome.aim.target, name, outcome.from)
        : sc.barMissedDown(outcome.aim.target, name, outcome.from);
      warn = true;
      // A pick can move the deck part of the way to the aim: the press then claims no bracket.
      const low = Math.min(...permits);
      const still = [...pickedAdds, ...pickedCuts].every((l) => !l.bracketAfter?.length || Math.min(...l.bracketAfter) === low);
      confirmWarn = {
        what: sc.confirmWarn.missed(outcome.aim.target),
        fix: outcome.aim.choice === "up" ? sc.confirmWarn.missedUp : sc.confirmWarn.missedDown,
        apply: still ? sc.confirm.applyStay(outcome.from) : undefined,
      };
    } else {
      sentence = null;
    }
  }
  const h = sc.history;
  // "Applied … on DATE" (History B and C): the applied set's own day, its newest answered line; the run's day only when no
  // line says when it was answered.
  const appliedDay = (set: readonly LineItem[]) => {
    const at = set.map((l) => l.verdictAt).filter((v): v is string => !!v).sort().at(-1);
    return at ? historyDay(at) : past!.date;
  };
  // History B's lead is two copy rows; each draws in its own span so the copy editor finds both (`lead` below only gates).
  const oldRunParts = !waiting && !past?.stale && appliedSet && past
    ? [h.oldRunLead(appliedSet.length / 2, appliedDay(appliedSet)), h.oldRunRest(lines.filter(isOpen).length)] as const : null;
  const lead = waiting ? null : past?.stale
    // History C: the lists, then what was applied from them and when.
    ? (appliedOn("add") + appliedOn("cut") > 0
      ? `${h.staleLists(adds.length, cuts.length)}${h.staleApplied(h.pair(appliedOn("add"), appliedOn("cut")), appliedDay(lines.filter((l) => l.verdict === "accepted")))}`
      : h.staleListsOnly(adds.length, cuts.length))
    : appliedSet
      // History B says when the set went in, and that the rest can still be picked.
      ? (oldRunParts
        ? oldRunParts.filter(Boolean).join(" ")
        : sc.run.appliedLead(appliedSet.length / 2, lines.filter(isOpen).length))
      : cap === 0 ? null : sc.results.lead(cap);
  // History B on desktop names the version the rest stay pickable on (the phone keeps the shorter line).
  // Nothing left to pick: no clause at either width.
  const leadWide = !waiting && past && !past.stale && appliedSet && past.version != null && lines.some(isOpen)
    ? ` ${h.oldRunRestVersion(lines.filter(isOpen).length, past.version)}` : null;
  // History C's lead is bold up to its ` · ` (`5 to add and 5 to cut · 2 + 2 applied on Oct 19.`); every other at its first stop.
  const leadFull: readonly [ReactNode, ReactNode] | null = lead === null ? null : oldRunParts
    ? [<span key="a">{oldRunParts[0]}</span>, oldRunParts[1] ? <> <span>{oldRunParts[1]}</span></> : ""] as const
    : past?.stale && lead.includes(" · ")
      ? [lead.slice(0, lead.indexOf(" · ")), lead.slice(lead.indexOf(" · "))] as const : leadSentence(lead, ". ");
  const leadParts = demo && leadFull ? ([leadFull[0], ""] as const) : leadFull;
  const confirmBracket = confirmWarn ? null : bracketText(outcome);

  return (
    <div data-sc-run={waiting ? "wait" : "results"} data-sc-past={past ? (past.stale ? "stale" : "live") : undefined}
      // `.sc` gap 16px, live run and History alike; History B's note sits 10px under the heading.
      className={`flex flex-col gap-[16px] ${past && !past.stale ? "mt-[10px]" : "mt-[12px]"}`}>
      {past ? (past.stale ? (
        // History C: the shipped past-run note, in History's own box.
        <p data-sc-past-note="" className="m-0 rounded-[10px] px-[14px] py-[11px] text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-body)", border: "1px solid var(--border-strong)", background: "var(--surface-sunken)" }}>
          {past.moved ? tuningHubCopy.history.pastNote(past.moved) : tuningHubCopy.history.pastNoteUncounted}
        </p>
      ) : (
        // History B: still live, each change checked against the deck as it is now.
        <p data-sc-past-note="" className="m-0 max-w-[760px] text-[13px] leading-[1.6]" style={{ color: "var(--fg-body)", textWrap: "pretty" }}>
          {tuningHubCopy.history.review.note.suggested(past.date)}
        </p>
      )) : null}
      {undone !== null ? <Undone text={sc.undone(undone)} /> : null}
      {past ? (
        // You asked beside the outcome on desktop, stacked on a phone (History B and C, `.sbs`).
        <div data-sc-side-by-side="" className="flex flex-col gap-[16px] md:grid md:grid-cols-2 md:items-start md:gap-[16px]">
          {ask && youAsked ? <YouAsked ask={ask} full={!waiting && short === null} /> : null}
          <div className="flex min-w-0 flex-col gap-[8px]">
            {leadParts ? (
              <p className="m-0 max-w-[760px] text-[13px] leading-[1.6]" style={{ color: "var(--fg-body)", textWrap: "pretty" }} data-sc-lead="">
                <b className="font-semibold" style={{ color: "var(--fg)" }}>{leadParts[0]}</b>
                {leadWide ? (
                  <>
                    <span data-sc-lead-narrow="" className="md:hidden">{leadParts[1]}</span>
                    <span data-sc-lead-wide="" className="hidden md:inline">{leadWide}</span>
                  </>
                ) : leadParts[1]}
              </p>
            ) : null}
            {readFrom}
          </div>
        </div>
      ) : ask && youAsked ? <YouAsked ask={ask} full={!waiting && short === null} /> : null}
      {/* Once in, the clock stays only for a run that came up short of the ask (Wait E); the Results boards draw none. */}
      {clockFrom && (waiting || ofAsk !== null) ? (
        <Clock startedAt={clockFrom} adds={adds.length} cuts={cuts.length} n={n} done={!waiting} />
      ) : null}
      {short ? <ShortHead leftOut={(report?.drops ?? []).flatMap((d) => (d.side === "add" && d.rule === "bracketAim" && d.name ? [d.name] : []))} facts={short} n={n} ask={ask} credits={credits} onNewRun={onNewRun} /> : null}
      {ofAsk ? (
        <Notice
          edge="var(--warning)"
          data="finished-short"
          text={sc.wait.finishedShort(
            adds.length, cuts.length, ofAsk.side === "add" ? sc.short.sideAdditions : sc.short.sideCuts, ofAsk.short, ofAsk.asked,
            sc.short.reasons[ofAsk.reason ?? "none"],
          )}
        />
      ) : null}
      {leadParts && !past ? (
        <p className="m-0 max-w-[760px] text-[13px] leading-[1.6]" style={{ color: "var(--fg-body)" }} data-sc-lead="">
          <b className="font-semibold" style={{ color: "var(--fg)" }}>{leadParts[0]}</b>
          {leadParts[1]}
        </p>
      ) : null}
      {!waiting && maybeRead.length > 0 && !adds.some(fromMaybe) ? (
        <p data-sc-maybe-checked="" className="m-0 flex items-start gap-[7px] text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-muted)" }}>
          <span aria-hidden className="flex h-[19px] flex-none items-center"><MaybeMark size={14} /></span>
          {sc.maybe.checked(maybeRead.length)}
        </p>
      ) : null}
      {!waiting && emptyMaybe ? (
        <p data-sc-maybe-empty="" className="m-0 flex items-start gap-[7px] text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-muted)" }}>
          <span aria-hidden className="flex h-[19px] flex-none items-center"><MaybeMark size={14} /></span>
          {sc.maybe.empty}
        </p>
      ) : null}
      {past ? null : readFrom}
      {whyHeld ? <WhyBox lead={null} /> : why?.lead ? <WhyBox lead={why.lead} /> : null}
      {showGroupSwitch ? (
        <div className="flex items-center gap-[10px] md:justify-end">
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--fg-faint)" }}>{sc.results.group}</span>
          <SegmentedSwitch
            kind="radio"
            ariaLabel={DECK_GROUPING_ARIA}
            value={grouping}
            onChange={setGrouping}
            segments={[
              { value: "type", label: DECK_GROUPING_LABELS.type },
              { value: "role", label: DECK_GROUPING_LABELS.role },
            ]}
          />
        </div>
      ) : null}
      {/* Once the run is in, so nothing lands above a list being picked from. */}
      {!waiting && lines.some((l) => l.gameChanger) ? (
        <MarkKey marks={factComboEntries([{ facts: ["gameChanger"] }], { combo: false })} regionAria={cardMarkCopy.keyRegionAria} boxed />
      ) : null}
      <div className="md:hidden">
        <SegmentedSwitch
          kind="tabs"
          fill
          ariaLabel={sc.run.halves}
          value={half}
          onChange={setHalf}
          segments={(["add", "cut"] as const).map((side) => {
            const rows = side === "add" ? adds : cuts;
            const k = (side === "add" ? pickedAdds : pickedCuts).length;
            const notYet = waiting && side === "cut" && live.phase === "additions" && rows.length === 0;
            const name = side === "add" ? sc.results.additions : sc.results.cuts;
            return {
              value: side,
              // While a half is still arriving it carries the wait's dot (Wait A to D: `.seg2 .sd`).
              label: waiting && !sideIn(side) ? (
                <span className="inline-flex items-center gap-[7px]">
                  <span
                    aria-hidden
                    data-sc-half-dot={side}
                    className="size-[7px] flex-none rounded-full"
                    style={{ background: "var(--accent)", boxShadow: "0 0 0 3px color-mix(in oklab, var(--accent) 22%, transparent)" }}
                  />
                  {name}
                </span>
              ) : name,
              // A stale run counts its rows (History C); a side with nothing picked and a set applied says so (History B,
              // Results-3 D); otherwise `k picked`.
              count: (() => {
                const applied = appliedSet ? appliedSet.filter((l) => l.side === side).length : 0;
                const full = readOnly ? false : k === 0 ? applied > 0 : k >= cap;
                return (
                  <span className="font-mono text-[11px]" style={{ color: full ? "var(--success)" : "var(--fg-faint)" }}>
                    {notYet ? sc.run.next : readOnly ? rows.length : k === 0 && applied > 0 ? sc.results.applied(applied) : sc.results.chosen(k)}
                  </span>
                );
              })(),
            };
          })}
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-[16px] md:grid-cols-2 md:gap-[18px]">
        {column("add")}
        {short?.kind === "noCuts" ? (
          <p data-sc-no-cuts="" className={`${half === "cut" ? "block" : "hidden"} m-0 text-[12.5px] md:block`} style={{ color: "var(--fg-body)" }}>{ask?.miss ? sc.short.noCutsMiss : sc.short.noCuts(ask?.units ?? 1)}</p>
        ) : column("cut")}
      </div>
      {pickError ? <MutationError message={pickError} /> : null}
      {drift && !readOnly ? <DriftLine at={drift.at} over={drift.over} onTopOff={drift.onTopOff} onProposedCuts={drift.onProposedCuts} /> : null}
      {readOnly || (appliedBar && !demo && appliedSet !== null) ? null : (
        <div
          data-sc-bar=""
          data-sc-bar-done={appliedBar || undefined}
          // Pinned over the phone's shell foot, never under it: the tab bar (`--tabbar-h`) and whatever bar holds the deck
          // page's foot (the quick-add dock, `--deck-foot-h`, which `useDeckFootClearance` publishes, 0 when none is drawn).
          className={`sticky bottom-[calc(var(--tabbar-h,0px)+var(--deck-foot-h,0px))] md:bottom-0 z-10 -mx-[16px] flex ${slim ? "flex-row flex-wrap items-center gap-x-[12px] gap-y-[8px] py-[8px]" : "flex-col items-stretch gap-[8px] pb-[12px] pt-[10px]"} px-[16px] [border-top:1px_solid_var(--border-strong)] md:mx-0 md:flex-row md:flex-wrap md:items-center md:gap-[14px] md:rounded-[11px] md:py-[10px] md:pl-[16px] md:pr-[12px] md:[border:1px_solid_var(--border-strong)]`}
          style={{
            background: "var(--elevated-hover)",
            boxShadow: "0 -10px 24px rgba(0,0,0,.35)",
            borderLeft: appliedBar ? "3px solid var(--success)" : undefined,
          }}
        >
          <div className={`${slim ? "contents md:flex" : "flex"} min-w-0 flex-1 flex-col gap-[3px]`}>
            <div className={slim ? "flex min-w-0 flex-1 flex-col gap-[2px] md:contents" : "contents"}>
            <p className="m-0 flex flex-wrap items-baseline gap-x-[12px] font-mono text-[13px] font-semibold" style={{ color: "var(--fg)" }} data-sc-tally="">
              {/* Nothing picked: only the quiet count (Results-3 A), no green or red. */}
              {!waiting && !appliedBar && t.adds === 0 && t.cuts === 0 ? (
                <span data-sc-tally-quiet="" className="text-[12px] font-normal" style={{ color: "var(--fg-faint)" }}>{sc.run.nonePicked}</span>
              ) : (
                <>
                  <span style={{ color: "var(--success)" }}>{sc.run.tallyIn(shown.adds)}</span>
                  <span style={{ color: "var(--avail-over-fg)" }}>{sc.run.tallyOut(shown.cuts)}</span>
                  {meta ? <span className={`${slim ? "hidden md:inline" : ""} text-[11px] font-normal`} style={{ color: "var(--fg-faint)" }}>{meta}</span> : null}
                </>
              )}
            </p>
            {slim && phone ? (
              <p data-sc-bar-phone="" className={`m-0 text-[11px] leading-[1.45] md:hidden ${warn ? "font-sans text-[12px]" : "font-mono"}`} style={{ color: warn ? "var(--warning)" : "var(--fg-faint)" }}>{phone}</p>
            ) : null}
            </div>
            {sentence === null || (demo && !warn) ? null : (
              <p className={`${slim ? "hidden md:block" : ""} m-0 text-[12px] leading-[1.5]`} style={{ color: warn ? "var(--warning)" : "var(--fg-muted)" }} data-sc-bar-line="">
                {warn ? (
                  <>
                    <b className="font-semibold" style={{ color: "var(--fg)" }}>{leadSentence(sentence, ". ")[0]}</b>
                    {leadSentence(sentence, ". ")[1]}
                  </>
                ) : sentence}
              </p>
            )}
            {press?.note ? (
              <p role="note" className="m-0 text-[12px] leading-[1.5]" style={{ color: "var(--fg-body)" }} data-sc-press-note="">{press.note}</p>
            ) : null}
          </div>
          {appliedSet !== null && !waiting ? (
            <button
              type="button"
              onClick={() => void undo()}
              aria-disabled={busy !== null || undefined}
              className={`h-[44px] ${slim ? "order-last basis-full md:order-none md:basis-auto" : "w-full"} rounded-[8px] px-[14px] text-[13px] font-medium md:h-[36px] md:w-auto text-[color:var(--fg-body)] [border:1px_solid_var(--border-strong)] hover:[border-color:var(--fg-muted)] transition-colors`}
            >
              <SteadyLabel hold={[sc.undoing, sc.bar.undo(appliedSet.length)]}>{busy === "undo" ? sc.undoing : sc.bar.undo(appliedSet.length)}</SteadyLabel>
            </button>
          ) : null}
          {appliedBar || demo ? null : (
            <button
              type="button"
              onClick={() => {
                if (!applyOn) return;
                if (press) {
                  press.onPress(pickedAdds.map((l) => l.id), pickedCuts.map((l) => l.id));
                  return;
                }
                setPullFigures(null);
                setOpened((n) => n + 1);
                setConfirming(true);
              }}
              aria-disabled={!applyOn || undefined}
              aria-busy={press?.pending || undefined}
              data-sc-apply=""
              className={`h-[44px] ${slim ? "flex-none" : "w-full"} whitespace-nowrap rounded-[8px] px-[16px] text-[13px] font-semibold md:h-[36px] md:w-auto transition-colors ${applyOn
                ? "bg-[color:var(--accent)] text-[color:var(--bg)] hover:bg-[color:var(--accent-hover)]"
                : "cursor-default bg-transparent text-[color:var(--fg-disabled)] [border:1px_solid_var(--border-strong)]"}`}
            >
              {press ? press.label(Math.max(t.adds, t.cuts) || cap) : applyOn ? sc.bar.apply(t.adds * 2) : sc.run.applyOff}
            </button>
          )}
        </div>
      )}
      {!readOnly && appliedBar && !demo && appliedSet !== null ? (
        <ToolDone
          testId="sc-done"
          head={sc.bar.appliedHead}
          body={sc.bar.appliedLine}
          action={(
            <button
              type="button"
              onClick={() => void undo()}
              aria-disabled={busy !== null || undefined}
              className="inline-flex h-[44px] flex-1 cursor-pointer items-center justify-center rounded-[8px] bg-transparent px-[14px] text-[13px] font-medium text-[color:var(--fg-body)] [border:1px_solid_var(--border-strong)] md:h-[34px] md:flex-none"
            >
              <SteadyLabel hold={[sc.undoing, sc.bar.undo(appliedSet.length)]}>{busy === "undo" ? sc.undoing : sc.bar.undo(appliedSet.length)}</SteadyLabel>
            </button>
          )}
        />
      ) : null}
      {undoError ? <MutationError message={undoError} /> : null}
      {confirming ? (
        <SuggestedChangesConfirm
          adds={pickedAdds}
          cuts={pickedCuts}
          bracket={confirmBracket ? `${confirmBracket[0].toUpperCase()}${confirmBracket.slice(1)}.` : ""}
          warn={confirmWarn}
          checking={checking}
          busy={busy === "apply"}
          onApply={() => void apply()}
          onClose={() => setConfirming(false)}
          deckId={deckId}
          ownedFromOtherDecks={ownedFromOtherDecks}
          sourceFigures={pullFigures && pullFigures.key === figureKey
            ? afterStaged(pullFigures.map, pickedAdds.flatMap((l) => {
              const claim = staged.get(l.id);
              return claim && heldInOtherDecks(l, ownedFromOtherDecks) ? [{ deckId: claim.id, oracleId: l.cardOracleId }] : [];
            }))
            : undefined}
          staged={staged}
          onStage={(id, claim) => setStaged((m) => {
            const next = new Map(m);
            if (claim) next.set(id, claim);
            else next.delete(id);
            return next;
          })}
        />
      ) : null}
      {failed !== null ? <DeckRefusalToast key={failed} title={sc.applyFailed.title} detail={failedDetail} onDone={() => setFailed(null)} /> : null}
    </div>
  );
}

/** The bar's and the confirmation's words for a Keep set that leaves its bracket: the card that moves it, and the first card
 *  the player can still pick that would hold it. */
function movedWords(
  aim: NonNullable<V2Ask["bracket"]>, move: SetMove, picked: readonly LineItem[], pickable: readonly LineItem[],
): { to: number; meta: string; part: string; sentence: string; what: string; fix: string } {
  const c = suggestedChangesV2Copy.barMoved;
  const { to } = move;
  const name = BRACKET_NAMES[to as Bracket];
  const range = aim.low !== undefined && aim.low !== aim.target;
  const kept = range ? c.keptRange(aim.low!, aim.target) : String(aim.target);
  const cause = picked.find((l) => l.id === move.causeId);
  const hold = move.holdIds.map((id) => pickable.find((l) => l.id === id)).find((l) => l !== undefined);
  const tail = !cause ? c.several(to, kept)
    : cause.side === "cut"
      ? (hold ? c.cutHold(cause.cardName, to, hold.cardName, kept) : c.cutLeave(cause.cardName, to, kept))
      : (hold ? c.addHold(cause.cardName, to, hold.cardName, kept) : c.addLeave(cause.cardName, to, kept));
  const w = suggestedChangesV2Copy.confirmWarn;
  const [what, fix] = !cause ? [w.several(to), w.changeFix(kept)]
    : cause.side === "cut"
      ? [w.cut(cause.cardName, to), hold ? w.addFix(hold.cardName, kept) : w.keepFix(cause.cardName, kept)]
      : [w.add(cause.cardName, to), hold ? w.cutFix(hold.cardName, kept) : w.leaveFix(cause.cardName, kept)];
  return {
    to, what, fix,
    meta: c.meta(kept, to, name),
    part: `${to} · ${name}`,
    sentence: `${c.lead(range ? kept : `${kept} · ${BRACKET_NAMES[aim.target as Bracket]}`)} ${tail}`,
  };
}

/**
 * The picker's "→ N cards" with the confirmation's other staged pulls already taken (#2425 round 6): two additions
 * staged from one deck leave it two cards smaller, so the second picker's figure counts the first. A pull of the SAME
 * card is not subtracted from its own figure (that figure is the one the pull describes), and a pull counts only when
 * its card is still in that deck's draft (`inDraft` on its own figure, read with the rest): a pull of a card the draft
 * already cut only writes a release and leaves the deck its size (#2425 round 7). Unknown is not counted. Exported for
 * its test.
 */
export function afterStaged(
  figures: ReadonlyMap<string, SourceDeckFigure>, staged: readonly { deckId: string; oracleId: string }[],
): Map<string, SourceDeckFigure> {
  if (staged.length === 0) return new Map(figures);
  const out = new Map<string, SourceDeckFigure>();
  for (const [key, figure] of figures) {
    const [deckId, oracleId] = key.split(":");
    const taken = staged.filter((p) => p.deckId === deckId && p.oracleId !== oracleId
      && figures.get(`${p.deckId}:${p.oracleId}`)?.inDraft === true).length;
    out.set(key, taken === 0 ? figure : { ...figure, built: Math.max(0, figure.built - taken) });
  }
  return out;
}

function Notice({ edge, text, data }: { edge: "var(--warning)" | "var(--accent)"; text: string; data: string }) {
  const [head, rest] = leadSentence(text, ". ");
  return (
    <div data-sc-notice={data} className={`${NOTICE_BOX} !mt-0 px-[14px] py-[11px]`} style={noticeStyle(edge)}>
      <p className="m-0 text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-body)" }}>
        <span className="font-semibold" style={{ color: "var(--fg)" }}>{head}</span>
        {rest}
      </p>
    </div>
  );
}

/** You asked (Results boards): the request quoted, or that there was none, over the count, the bracket and the limits. */
/** `full`: every swap was found, so no short head says what came back. */
function YouAsked({ ask, full }: { ask: V2Ask; full: boolean }) {
  const r = sc.run;
  // The count is bold, and an aim (not a keep) is bold in its bracket's ink (Results-20 A).
  const parts: ReactNode[] = [<b key="n" className="font-medium" style={{ color: "var(--fg-muted)" }}>{r.askedCount(ask.requestedCount)}</b>];
  if (ask.bracket) {
    // What the run was asked, as it was stored: never the deck's bracket today, which may have moved since.
    const b = ask.bracket.target;
    const name = BRACKET_NAMES[b as Bracket];
    const low = ask.bracket.low;
    parts.push(ask.bracket.choice === "keep" ? (
      low !== undefined && low < b
        ? r.askedKeepRange(low, b, `${BRACKET_NAMES[low as Bracket]} or ${name}`)
        : r.askedKeep(b, name)
    ) : (
      <b key="aim" data-sc-asked-aim="" className="font-medium" style={{ color: `var(--bracket-${b})` }}>{sc.results.aimed(b, name)}</b>
    ));
  }
  if (ask.restrictions) {
    const { capCents, sets, ownedOnly, otherDecks } = ask.restrictions;
    parts.push(capCents === null ? r.askedNoCap : r.askedCap(formatCapCents(capCents)));
    parts.push(sets.length === 0 ? r.askedAnySet : r.askedSets(sets.map((s) => s.toUpperCase()).join(", ")));
    parts.push(!ownedOnly ? r.askedAnyCard : !otherDecks ? r.askedOwned : (
      <span key="owned">{r.askedOwned}, <b className="font-medium" style={{ color: "var(--fg-muted)" }}>{r.askedOtherDecks}</b></span>
    ));
  }
  // A strategy can be short of fewer than 5 cards, so a run that found them all may still have given a credit back.
  if (full && ask.toward && ask.few) parts.push(sc.short.fewCredit);
  return (
    <div data-sc-asked="" className="flex flex-col gap-[6px] rounded-[10px] px-[14px] py-[12px]" style={{ background: "var(--surface-rail)", border: "1px solid var(--border)" }}>
      <p className="m-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--fg-faint)" }}>{sc.results.youAsked}</p>
      {ask.toward ? <p data-sc-toward="" className="m-0 text-[13.5px] font-semibold leading-[1.55]" style={{ color: "var(--fg)" }}>{strategyIdeasCopy.toward.aimed(ask.toward)}</p> : null}
      {ask.request ? (
        <p className="m-0 text-[13.5px] leading-[1.55]" style={{ color: "var(--fg)" }}>{`“${ask.request}”`}</p>
      ) : ask.toward ? null : (
        <p className="m-0 text-[13px] italic" style={{ color: "var(--fg-muted)" }}>{sc.results.noRequest}</p>
      )}
      <p className="m-0 font-mono text-[10.5px] leading-[1.6]" style={{ color: "var(--fg-faint)" }}>
        {parts.map((part, i) => <Fragment key={i}>{i > 0 ? " · " : null}{part}</Fragment>)}
      </p>
    </div>
  );
}

/** Why these cards (Why-These A to C, `.owhy`): the You asked box's look, its lead, or the held line while the run
 *  streams (`lead` null). */
function WhyBox({ lead }: { lead: string | null }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-sc-why={lead === null ? "held" : ""}
      className="flex flex-col gap-[8px] rounded-[10px] px-[14px] py-[12px]"
      style={{ background: "var(--surface-rail)", border: "1px solid var(--border)" }}
    >
      <p id={titleId} className="m-0 font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--fg-faint)" }}>
        {sc.whyBox.title}
      </p>
      {lead === null ? (
        <p className="m-0 text-[12.5px] italic leading-[1.55]" style={{ color: "var(--fg-faint)", textWrap: "pretty" }}>{sc.whyBox.heldBox}</p>
      ) : (
        <p className="m-0 text-[13.5px] leading-[1.55]" style={{ color: "var(--fg)", textWrap: "pretty" }}>{lead}</p>
      )}
    </section>
  );
}

/** A list's own line under its count (Why-These `.sline`): the side's glyph, then its line with up to two card links, or
 *  the held line while the run streams (`parts` null). */
function WhySideLine({ side, parts, art, list }: {
  side: "add" | "cut";
  parts: readonly V2WhyPart[] | null;
  art: ReadonlyMap<string, string | null>;
  /** The list the line sits over, in the order drawn: a link pages it, as the rows do. */
  list: readonly LineItem[];
}) {
  return (
    <p
      data-sc-why-side={side}
      data-sc-why-held={parts === null || undefined}
      className={`m-0 grid grid-cols-[14px_minmax(0,1fr)] items-baseline px-[2px] pb-[4px] text-[12.5px] leading-[1.55] ${parts === null ? "italic" : ""}`}
      style={{ color: parts === null ? "var(--fg-faint)" : "var(--fg-body)", textWrap: "pretty" }}
    >
      <span
        aria-hidden
        className="font-mono text-[12px] font-semibold not-italic"
        style={{ color: side === "add" ? "var(--accent-text)" : "var(--fg-faint)" }}
      >
        {side === "add" ? "+" : "−"}
      </span>
      <span>
        {parts === null ? sc.whyBox.heldSide : <CardSet cards={list.map((l) => ({ oracleId: l.cardOracleId, name: l.cardName, imageUri: l.cardImageUri }))}>{parts.map((part, i) => ("card" in part ? (
          // The link is 13px against the line's 12.5 (Why-These `.cn`).
          <span key={i} className="text-[13px]"><CardName oracleId={part.oracleId} name={part.card} imageUri={art.get(part.oracleId) ?? null} /></span>
        ) : <Fragment key={i}>{part.text}</Fragment>))}</CardSet>}
      </span>
    </p>
  );
}

/** The Undo's notice (Apply C): the fact edge on the plain surface, its first sentence bold. */
function Undone({ text }: { text: string }) {
  const [head, rest] = leadSentence(text, ". ");
  return (
    <p
      data-sc-notice="undone"
      className="m-0 rounded-[9px] px-[12px] py-[10px] text-[12.5px] leading-[1.5]"
      style={{ background: "var(--surface)", border: "1px solid var(--border)", borderLeft: "3px solid var(--fact)", color: "var(--fg-body)" }}
    >
      <b className="font-semibold" style={{ color: "var(--fg)" }}>{head}</b>
      {rest}
    </p>
  );
}

/** `text` with its leading count bold (the side chip's `.cc b`: "**3** picked"). */
function LeadCount({ text, color }: { text: string; color: string }) {
  const m = /^\d+/.exec(text);
  if (!m) return <>{text}</>;
  // One inline box: inside the chip's inline-flex, a bare text node after the figure would be its own flex item and lose
  // its leading space ("2applied").
  return (
    <span data-sc-lead-count="">
      <b className="font-semibold" style={{ color }}>{m[0]}</b>
      {text.slice(m[0].length)}
    </span>
  );
}

/** `text` with `part` bold in `color` (a bracket's figure in its own ink). */
function Emph({ text, part, color }: { text: string; part: string; color: string }) {
  const i = text.indexOf(part);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <b data-sc-bracket-figure="" className="font-semibold" style={{ color }}>{part}</b>
      {text.slice(i + part.length)}
    </>
  );
}

/** The wait's counts with each count bold (Wait `.so b`: "**4 to add** and **0 to cut** so far"). */
function Counts({ text, adds, cuts }: { text: string; adds: number; cuts: number }) {
  const parts = [`${adds} to add`, `${cuts} to cut`];
  const out: ReactNode[] = [];
  let rest = text;
  for (const part of parts) {
    const i = rest.indexOf(part);
    if (i < 0) continue;
    out.push(rest.slice(0, i), <b key={part} className="font-semibold" style={{ color: "var(--fg)" }}>{part}</b>);
    rest = rest.slice(i + part.length);
  }
  out.push(rest);
  return <>{out}</>;
}

/**
 * The wait's clock (Wait A to D): the time since the run began, what has arrived, the usual time, and two notes. Once
 * the run is made in front of the reader it stays as Wait E draws it: stopped at the run's time, `· done`, the usual
 * time, and no notes or leave line.
 */
function Clock({ startedAt, adds, cuts, n, done }: { startedAt: Date; adds: number; cuts: number; n: number; done: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done]);
  const elapsed = Math.max(0, now - startedAt.getTime());
  const secs = Math.floor(elapsed / 1000);
  const note = done ? null : elapsed >= SLOWER_NOTE_MS ? sc.wait.slower : elapsed >= SLOW_NOTE_MS ? sc.wait.slow : null;
  const [noteHead, noteRest] = note ? leadSentence(note, ". ") : ["", ""];
  return (
    <div
      data-sc-clock={done ? "done" : ""}
      className="relative flex flex-col gap-[8px] overflow-hidden rounded-[12px] px-[16px] py-[12px]"
      style={{ background: "var(--surface-rail)", border: "1px solid var(--border)" }}
    >
      <p className="m-0 flex flex-wrap items-baseline gap-x-[12px] gap-y-[4px]">
        <span className="font-mono text-[24px] font-semibold" style={{ color: "var(--fg)" }} data-sc-elapsed="">
          {`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}
        </span>
        <span className="text-[13px]" style={{ color: "var(--fg-body)" }} data-sc-clock-counts="">
          <Counts text={done ? sc.wait.done(adds, cuts) : sc.wait.soFar(adds, cuts)} adds={adds} cuts={cuts} />
        </span>
        <span className="font-mono text-[10.5px] max-md:basis-full" style={{ color: "var(--fg-faint)" }}>{usualFor(n)}</span>
      </p>
      {note ? (
        <p data-sc-wait-note={elapsed >= SLOWER_NOTE_MS ? "slower" : "slow"} className="m-0 rounded-[9px] px-[12px] py-[10px] text-[12.5px] leading-[1.55]"
          style={{ background: "var(--elevated-hover)", border: "1px solid var(--border-strong)", borderLeft: "3px solid var(--accent)", color: "var(--fg-body)" }}>
          <span className="font-semibold" style={{ color: "var(--fg)" }}>{noteHead}</span>
          {noteRest}
        </p>
      ) : null}
      {done ? null : <p className="m-0 text-[12px] leading-[1.5]" style={{ color: "var(--fg-muted)" }}>{sc.wait.leave}</p>}
      {/* The working line along the foot; a finished run drops it (Wait E: `.ws2.fin`). */}
      {done ? null : (
        <span
          aria-hidden
          data-sc-progress=""
          className="pointer-events-none absolute bottom-0 left-0 h-[2px] w-[38%]"
          style={{ background: "linear-gradient(90deg, transparent, var(--accent), transparent)" }}
        />
      )}
    </div>
  );
}

/** A run under N (Short-Run A and B), or with no cuts (plan P4): how many, what bound it, and the credit. */
function ShortHead({ facts, n, ask, leftOut, credits, onNewRun }: {
  /** The strategy's cards the bracket left out, on a run aimed at one. */
  leftOut: readonly string[];
  facts: ShortFacts; n: number; ask: V2Ask | null; credits: { left: number; total: number } | null; onNewRun: () => void;
}) {
  const s = sc.short;
  // What the run's own unit charged (or gave back): never the current price of its count.
  const units = ask?.units ?? 1;
  if (facts.kind === "noCuts") {
    return <Notice edge="var(--warning)" data="no-cuts" text={ask?.miss ? (facts.bound ? s.noCutsBoundMiss : s.noCutsMiss) : facts.bound ? s.noCutsBound : s.noCuts(units)} />;
  }
  const word = (facts.side === "add" ? s.additions : s.cuts)(facts.found);
  let head: string;
  let body: string;
  let credit: string;
  let link: string | null = null;
  if (facts.kind === "refunded") {
    head = s.refundHead(facts.found, word);
    body = s.refundBody(n, units);
    credit = credits ? s.refundCreditLeft(units, credits.left, credits.total) : s.refundCredit(units);
  } else if (facts.kind === "short") {
    head = s.refundHead(facts.found, word);
    body = (ask?.toward ? s.towardShort : s.shortBody)(n, facts.found);
    credit = ask?.few ? s.fewCredit : s.shortCredit(units);
  } else {
    const capCents = ask?.restrictions?.capCents ?? null;
    if (facts.reason === "overCap" && capCents !== null) {
      head = `${sc.results.shortCap(facts.found, formatCapCents(capCents))}.`;
      body = s.capBody(n, facts.dropped, formatCapCents(capCents), facts.found);
      credit = ask?.few ? s.fewCredit : s.capCredit(units);
      link = s.capLink;
    } else {
      head = facts.reason === "offSet" ? s.setHead(facts.found, word)
        : facts.reason === "notOwned" ? s.ownedHead(facts.found, word)
          : s.aimHead(facts.found, word);
      body = facts.exhausted ? s.ownedExhaustedBody(n, facts.found) : ask?.toward ? s.towardBound(n, facts.found, leftOut) : s.bodyBound(n, facts.found);
      credit = ask?.few ? s.fewCredit : s.boundCredit(units);
      link = s.boundLink;
    }
  }
  return (
    <div data-sc-short={facts.kind} className={`${NOTICE_BOX} !mt-0 gap-[6px] px-[14px] py-[12px]`} style={noticeStyle("var(--warning)")}>
      <p className="m-0 text-[13.5px] font-semibold" style={{ color: "var(--fg)" }}>{head}</p>
      <p className="m-0 text-[12.5px] leading-[1.55]" style={{ color: "var(--fg-body)" }}>{body}</p>
      <p className="m-0 flex flex-wrap items-center gap-x-[12px] font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
        {credit}
        {link ? (
          <button type="button" onClick={onNewRun} className={`flex min-h-[44px] items-center md:min-h-0 ${LINK}`}>{link}</button>
        ) : null}
      </p>
    </div>
  );
}
