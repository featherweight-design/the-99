"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  cutProposed,
  keepProposedCut,
  readCutsPanel,
  restoreProposedCut,
  runProposedCuts,
  sendProposedCut,
  undoProposedCut,
} from "../../app/decks/cuts-actions";
import { deckCutsCopy } from "../../lib/copy/deck-cuts";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import { isPriorResult, isPriorRun, okKeyOf, visitBaseline, type ToolBaseline } from "../../lib/decks/visit";
import type { MixRole } from "../../lib/decks/mix";
import { type CutItem, type CutsPanel } from "../../lib/tuning/cuts-state";
import { useCardDetailActions, useCardIntent } from "../cards/card-detail-provider";
import { awaitRunMaxFor, awaitRunSettled } from "./await-run";
import { CUTS_MODEL_TIMEOUT_MS } from "../../lib/tuning/limits";
import { usePreviewRow } from "./hover-preview";
import { useReviewRun } from "./review-run";
import { useOptimisticVerdict, useVerdictOverrides, VerdictOverridesProvider } from "./use-optimistic-verdict";
import { cutsBlocked } from "./cuts-free-count";
import { CutRowView, CutsFailedView, CutsView } from "./cuts-view";
import { CutsWaiting, type CutsWaitingFacts } from "./cuts-waiting";
import { useMergedRef } from "../ui/use-merged-ref";
import { useTarget } from "../discovery/targets-provider";
import { useDeckMaybe } from "./deck-maybe-handle";
import { captureEngagement } from "../../lib/analytics/posthog";

/**
 * Proposed cuts (Tuning hub R2, canvas C): the free pass COUNTS and names no card, and Look deeper
 * names the cuts. Mounted in the Tuning tab's hub after Suggested changes, for a deck over 100. It needs
 * no reading: a reading is made of a whole deck and this tool is for one that is over, so the two
 * preconditions exclude each other. It reads its own state on mount and never spends a credit without a press.
 *
 * States, off `CutsPanel` and what the reader just pressed: the count (C1, C5 thin), running (C2),
 * six named (C3), part answered and short (C4), refused (C6, all locked C6c), failed (C7), back to
 * 99 (C8). A result is shown only while the deck still matches the fingerprint it was made
 * against; a cut pressed from it re-chains that fingerprint server-side, so cutting does not bring
 * the offer back and any other edit does (README open 9).
 *
 * The server actions are injectable, so every state is testable without a request.
 */
export type CutsDeps = {
  /** `runId`: a past run History reopened (re-review), read in place of the newest. */
  read: (deckId: string, runId?: string | null) => Promise<CutsPanel | null>;
  run: (deckId: string, opts?: { runId?: string }) => Promise<DeckMutationResult>;
  /** `review`: pressed on a reopened past run, so the server re-checks the card, not the run. */
  cut: (itemId: string, review?: boolean) => Promise<DeckMutationResult>;
  /** Send to Maybeboard: a cut whose card lands in the box. Its Undo is `undo`. */
  send: (itemId: string, review?: boolean) => Promise<DeckMutationResult>;
  undo: (itemId: string, review?: boolean) => Promise<DeckMutationResult>;
  keep: (itemId: string) => Promise<DeckMutationResult>;
  restore: (itemId: string) => Promise<DeckMutationResult>;
};

const SERVER: CutsDeps = {
  read: readCutsPanel, run: runProposedCuts,
  cut: cutProposed, send: sendProposedCut, undo: undoProposedCut, keep: keepProposedCut, restore: restoreProposedCut,
};

const copy = deckCutsCopy.panel;
const WATCH_MS = 3000;

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function CutsPanelView({
  deckId,
  deps = SERVER,
  onSettled,
  revision,
  freshEachVisit = false,
  finishInPlace = false,
  onSeeRoleCards,
  waiting,
}: {
  deckId: string;
  /** What the page already knows of the count, for the shape drawn until the first read lands. Without it nothing is drawn. */
  waiting?: CutsWaitingFacts;
  deps?: CutsDeps;
  /** Inside the Tuning hub, where the tool is mounted only while it is open under the hub's tab
   *  row: at the line it always finishes in place (C8, STATES-tuning-hub "Back to 99: finishes in
   *  place in one line; must not vanish mid-view"), whatever retired the result that took it there.
   *  The first analysis writes the overview's Key cards into the result's fingerprint, so a result
   *  cut to 99 stops being current the moment the deck is analyzed; drawing nothing then left the
   *  hub's tab row over an empty panel (Hugh, 2026-10-14). Mounted on its own, a deck at the line
   *  still draws nothing, as before. */
  finishInPlace?: boolean;
  /** Hide a prior visit's result and open on the offer (`lib/decks/visit.ts`). Only where the
   *  prior is still reachable: inside the Tuning hub, beside History. Mounted on its own, the tool
   *  keeps showing its stored result, as it did before the hub. */
  freshEachVisit?: boolean;
  onSettled?: () => void;
  /** Small items 11, item 1: a role-overage row in What we counted opens that role's cards. The shell owns the list. */
  onSeeRoleCards?: (role: MixRole) => void;
  /** Changes whenever an input of the count changes elsewhere on the page (the list, the intent, the
   *  declared bracket), so the panel reads again rather than showing a result for a list that has gone. */
  revision?: string;
}) {
  const [panel, setPanel] = useState<CutsPanel | null>(null);
  // The rows' flips, so the lead and the counts read each answer the moment its row does.
  const overrides = useVerdictOverrides();
  const maybe = useDeckMaybe();
  // A past run History reopened here: its cuts are read in place of the newest run's.
  const review = useReviewRun("cuts");
  const reviewRunId = review?.runId ?? null;
  // Set by this panel's own Look deeper: from then on it reads its newest run, at once.
  const leftReview = useRef(false);
  // What was already stored when this visit to the deck began (`lib/decks/visit`, Hugh
  // 2026-10-11): a prior visit's cuts are not drawn and live only in History, and Look deeper
  // over them runs anew. Recorded by the first read that lands, in the same render as its panel,
  // so a prior result never paints once; a run finishing during the visit, or a remount within
  // it, still shows. The ref (the deck it was recorded for) keeps a later read from recording again.
  const [baseline, setBaseline] = useState<ToolBaseline | null>(null);
  const baselineDeck = useRef<string | null>(null);
  // The first read threw: the count failed, which is its own state and never a panel that vanishes
  // or a counting frame that never ends.
  const [loadFailed, setLoadFailed] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [refused, setRefused] = useState<string | null>(null);
  const [announced, setAnnounced] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The head is the tool's landing target (discovery R2, E11) wherever the panel is drawn: in the hub only once its
  // tile is gone, and mounted directly with the hub off.
  const target = useTarget("proposed-cuts");
  const headRef = useMergedRef(headingRef, target);
  // Each press takes a token, so a superseded press's late answer is never drawn.
  const token = useRef(0);
  const settledRef = useRef(onSettled);
  useEffect(() => { settledRef.current = onSettled; }, [onSettled]);

  // Reads can overlap (the mount's, a watch's, one after each verdict), and a slow one that was
  // ASKED first must not land over a newer answer: only the latest-asked read is drawn.
  const asked = useRef(0);
  // A read landing after the panel has gone (the reader left the deck mid-read) must not open a
  // visit for a deck the reader is no longer on.
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const reread = useCallback(async () => {
    const mine = ++asked.current;
    try {
      const next = await deps.read(deckId, leftReview.current ? null : reviewRunId);
      // A reopened past run is not the deck's state on arrival: an ordinary read records the baseline.
      if (next && !next.review && freshEachVisit && mounted.current && baselineDeck.current !== deckId) {
        baselineDeck.current = deckId;
        setBaseline(visitBaseline(deckId, "cuts", {
          okKey: okKeyOf(next.lastOkAt),
          // A pending run is drawn as running, and what it settles to happened during this visit.
          runId: next.run && next.run.status !== "pending" ? next.run.id : null,
        }));
      }
      if (mine === asked.current) {
        // Null is a refusal (the deck is gone, or not the reader's): there is no count to wait for.
        setPanel(next);
        setLoadFailed(next === null);
      }
      return next;
    } catch (e) {
      captureClientError("cuts.read", e);
      // A failed read leaves nothing trustworthy to draw: the old count or offer may describe a deck
      // the server has since changed, or hide a run that did finish. Draw the count-failed state.
      if (mine === asked.current) { setLoadFailed(true); setPanel(null); }
      return null;
    }
  }, [deps, deckId, freshEachVisit, reviewRunId]);

  // The first read; `onSettled` tells the tab its opening may finish.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading external state on mount, as the other panels do
    void reread().finally(() => { settledRef.current?.(); });
  }, [reread]);

  // The page's own edits (a sibling panel's apply, the bracket control, the description) change what
  // the count and a stored result are measured against; read again when the revision moves.
  const seenRevision = useRef(revision);
  useEffect(() => {
    if (seenRevision.current === revision) return;
    seenRevision.current = revision;
    void reread();
  }, [revision, reread]);

  // A run begun elsewhere (another tab, a reload mid-run) is re-read until it settles.
  // A reopened past run is drawn over a newer run's pending or failed state, never under it.
  const pendingId = !panel?.review && panel?.run?.status === "pending" ? panel.run.id : null;
  useEffect(() => {
    if (pendingId === null) return;
    const id = setInterval(() => void reread(), WATCH_MS);
    return () => clearInterval(id);
  }, [pendingId, reread]);

  const running = pressing || pendingId !== null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  if (panel === null && loadFailed) return <CutsFailedView headingRef={target} />;
  if (panel === null) return waiting ? <CutsWaiting {...waiting} review={reviewRunId !== null} /> : null;

  const { items, over, run } = panel;
  const cutCount = items.filter((i) => overrides.verdictOf(i) === "accepted").length;
  // A prior visit's result, and a prior visit's failed run, are hidden: the tool opens on its offer.
  const priorResult = isPriorResult(baseline, okKeyOf(panel.lastOkAt));
  const priorRun = isPriorRun(baseline, run?.id);
  // A reopened past run shows its cuts whatever the list has done since: each is re-checked.
  const reviewing = !!panel.review;
  const resultShown = reviewing ? items.length > 0 : panel.resultCurrent && items.length > 0 && !priorResult;
  // Back to 99: the cuts made from a result took the deck to the line, and it finishes in place.
  if (over === 0 && !finishInPlace && !(resultShown && (cutCount > 0 || reviewing))) return null;

  const failed = !running && !priorRun && !panel.review && run?.status === "failed";
  const refusedRun = failed && run.errorClass === "ungrounded";
  const blocked = cutsBlocked(panel);

  async function press() {
    if (running || blocked) return;
    const mine = ++token.current;
    if (review) { leftReview.current = true; review.leave?.(); }
    const runId = crypto.randomUUID();
    setPressing(true);
    setStartedAt(Date.now());
    setNow(Date.now());
    setRefused(null);
    setAnnounced(copy.announce.started);
    const request = deps.run(deckId, { runId }).catch(
      (e): DeckMutationResult => {
        captureClientError("cuts.run", e);
        return { ok: false, message: deckCutsCopy.run.refused };
      },
    );
    const result = await request;
    // Counted once the run is reserved, whether or not its reader stays for it.
    if (result.ok) captureEngagement("feature_used", { feature: "proposed_cuts" });
    // The action returns once the run is reserved; the server finishes it after the response. Read
    // until it settles (each read also redraws the panel's running state).
    // A panel left behind stops polling; the run is the server's and finishes regardless.
    // A cuts run has its own 170s deadline (G2), so the wait outlasts it rather than the shared 110s one.
    const waited = result.ok ? await awaitRunSettled(reread, runId, { aborted: () => token.current !== mine || !mounted.current, maxMs: awaitRunMaxFor(CUTS_MODEL_TIMEOUT_MS) }) : null;
    if (token.current !== mine) return;
    const next = waited ?? await reread();
    if (token.current !== mine) return;
    setPressing(false);
    if (!result.ok) {
      setRefused(result.message);
      setAnnounced(result.message);
      return;
    }
    const ran = next?.run;
    setAnnounced(
      ran?.status === "ok" ? copy.announce.ready(next?.items.length ?? 0)
        : ran?.status === "failed" && ran.errorClass === "ungrounded" ? copy.announce.refused
          : copy.announce.failed,
    );
    headingRef.current?.focus();
  }

  /** Resolves true only when THIS re-read is the one drawn: a newer read asked meanwhile (another
   *  row answered) discards it, and a row must then keep its flip until that newer read lands. */
  async function verdictSettled(announce: string, refusal?: string): Promise<boolean> {
    setAnnounced(announce);
    // A refusal retires the result it was about, which unmounts the row that drew it: so the panel
    // keeps the reason itself, and the next press or answered verdict clears it.
    setRefused(refusal ?? null);
    // `reread` takes its ticket synchronously, so this is the one it will compare against.
    const ticket = asked.current + 1;
    const next = await reread();
    return next !== null && ticket === asked.current;
  }

  return (
    <VerdictOverridesProvider value={overrides.value}>
      <CutsView
        panel={panel}
        verdictOf={overrides.verdictOf}
        sentOf={(item) => maybe?.holds(item.cutOracleId) ?? false}
        running={running}
        failed={failed}
        refusedRun={refusedRun}
        resultShown={resultShown}
        priorResult={priorResult}
        reviewing={reviewing}
        elapsed={clock(now - (startedAt ?? (run ? run.createdAt.getTime() : now)))}
        refused={refused}
        announced={announced}
        onPress={() => void press()}
        onSeeRoleCards={onSeeRoleCards}
        headingRef={headRef}
        renderRow={(item, rows, atLimit) => <CutRow item={item} panel={panel} deps={deps} items={rows} atLimit={atLimit} onSettled={verdictSettled} />}
      />
    </VerdictOverridesProvider>
  );
}

function CutRow({ item, panel, deps, items, atLimit = false, onSettled }: {
  item: CutItem; panel: CutsPanel; deps: CutsDeps; items: CutItem[]; atLimit?: boolean; onSettled: (announce: string, refusal?: string) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const { open } = useCardDetailActions();
  const intent = useCardIntent(item.cutOracleId);
  // Hover and press on the same card, answered or not (Hugh, 2026-10-12): every row that names a card has both. The hover
  // is on the thumbnail and the name ONLY, never the row: the reason below them is prose, and a preview over the row
  // covers the text being read (Hugh, 2026-10-12).
  const previewHandlers = usePreviewRow(item.cutImageUri);
  const openCard = (event: React.MouseEvent<HTMLElement>) =>
    open(item.cutOracleId, items.map((i) => ({ oracleId: i.cutOracleId, name: i.cutName, imageUri: i.cutImageUri })), undefined, { opener: event.currentTarget });

  // The row flips the moment it is pressed; a refusal rolls it back (`useOptimisticVerdict`).
  const optimistic = useOptimisticVerdict(item.verdict, item.id);
  const verdict = optimistic.verdict;
  const TARGET = { cut: "accepted", send: "accepted", keep: "dismissed", undo: "pending", restore: "pending" } as const;
  // A sent cut reads `accepted` like a Cut; it is the box holding the card that says it was sent (the press itself
  // answers before the box's read lands). Box rows come from the server, so a reload keeps the word.
  const maybe = useDeckMaybe();
  const [sentNow, setSentNow] = useState(false);
  const sent = verdict === "accepted" && (sentNow || (maybe?.holds(item.cutOracleId) ?? false));

  async function answer(kind: "cut" | "send" | "undo" | "keep" | "restore") {
    setBusy(kind);
    if (kind === "send") setSentNow(true);
    if (kind === "undo") setSentNow(false);
    const reviewing = !!panel.review;
    const result = (await optimistic.press(
      TARGET[kind],
      () => (kind === "cut" || kind === "send" || kind === "undo" ? deps[kind](item.id, reviewing) : deps[kind](item.id)),
      copy.refusals.generic,
    )) ?? { ok: false as const, message: copy.refusals.generic };
    // Busy until the follow-up read has replaced this row: a second press in that gap would repeat
    // the verdict and overwrite the answer with a refusal.
    if (!result.ok) {
      if (kind === "send") setSentNow(false);
      // A refusal means the list is not the one this row was named for: read again.
      await onSettled("", result.message);
      setBusy(null);
      return;
    }
    const landed = await onSettled(
      kind === "cut" ? copy.announce.cut(item.cutName)
        : kind === "send" ? copy.announce.sent(item.cutName)
        : kind === "undo" ? copy.announce.undone(item.cutName)
          : kind === "keep" ? copy.announce.kept : copy.announce.restored,
    );
    // The re-read has landed: the row is now the server's. A read another row's answer superseded
    // was discarded, so the flip holds until the newer read moves this row's server verdict.
    if (landed) optimistic.release();
    setBusy(null);
  }

  return (
    <CutRowView
      item={item}
      verdict={verdict}
      sent={sent}
      canSend={maybe !== null}
      reviewing={!!panel.review}
      chipSet={panel.chips}
      busy={busy !== null}
      atLimit={atLimit}
      onAnswer={(kind) => void answer(kind)}
      onOpen={openCard}
      previewHandlers={previewHandlers}
      intent={intent}
    />
  );
}
