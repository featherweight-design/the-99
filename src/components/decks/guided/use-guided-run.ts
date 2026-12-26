"use client";

// A guided build's run, read from the server while the player watches it (R1 to R5). The run is a row the server finishes in `after()`:
// this hook never runs anything, it reads that row every few seconds while it is going. No Overview is written for a run (Hugh,
// 2026-11-21): the player writes it with the Overview button. A retry is one press of `startGuidedAction` with the
// failed run's own picks.
import { captureClientError } from "../../../lib/sentry/capture-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { readGuidedStateAction, startGuidedAction } from "../../../app/decks/guided-actions";
import type { GuidedState } from "../../../lib/guided/store";
import { captureEngagement } from "../../../lib/analytics/posthog";

/** How often the run is read. The same beat as Upgrade's wait. */
export const GUIDED_POLL_MS = 3000;
/** The longest a run is watched before the window stops asking: past the run's own worst case (230s) and the reaper's 5 minutes. */
export const GUIDED_WATCH_CAP_MS = 6 * 60 * 1000;
export type GuidedRun = {
  run: GuidedState;
  /** A retry is out. */
  starting: boolean;
  /** The last retry was refused: nothing was spent, the failed run stays on screen. */
  refused: boolean;
  retry: () => void;
  /** Guided v2's wait (proposal): the last two reads failed. The run goes on server-side; the wait says it can't see it right now. */
  lost: boolean;
};
/** Two reads in a row that fail (6 s) before the wait says so: one slow read is not a lost connection. */
export const GUIDED_LOST_AFTER = 2;

/** Pure: the pick a retry sends again, from the run's own row. */
export function picksOfRun(run: GuidedState) {
  return { strategyKey: run.strategyKey, bracket: run.bracketTarget, poolMode: run.poolMode, budgetCents: run.budgetCents, kept: run.kept, direction: run.direction ?? null, ...(run.strategies?.length ? { strategies: run.strategies.map((s) => s.id) } : {}) };
}

export function useGuidedRun(deckId: string, initial: GuidedState): GuidedRun {
  const [run, setRun] = useState(initial);
  const [starting, setStarting] = useState(false);
  const [refused, setRefused] = useState(false);
  const [lost, setLost] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // The run, while it is going.
  const runId = run.id;
  const going = run.state === "running";
  // The step last drawn, read by the poll without restarting it: the watch cap and the lost count run over the whole wait.
  const stageNow = useRef(run.stage);
  /** The run whose end was counted. */
  const counted = useRef<string | null>(null);
  useEffect(() => { stageNow.current = run.stage; }, [run.stage]);
  useEffect(() => {
    if (!going) return;
    const began = Date.now();
    let misses = 0;
    const t = setInterval(async () => {
      if (Date.now() - began > GUIDED_WATCH_CAP_MS) { clearInterval(t); return; }
      const next = await readGuidedStateAction(deckId).catch((e) => { captureClientError("guided.poll", e); return null; });
      if (!alive.current) return;
      misses = next ? 0 : misses + 1;
      setLost(misses >= GUIDED_LOST_AFTER);
      // Two reads can be out at once, and both may bring the end.
      if (next && next.id === runId && next.state !== "running" && counted.current !== runId) {
        counted.current = runId;
        captureEngagement("guided_finished", { outcome: next.state });
      }
      // A v2 run moves through its steps while it is still running: each step it reaches is news for the wait.
      if (next && (next.id !== runId || next.state !== "running" || next.stage !== stageNow.current)) setRun(next);
    }, GUIDED_POLL_MS);
    return () => clearInterval(t);
  }, [deckId, runId, going]);

  const retry = useCallback(() => {
    if (starting) return;
    setStarting(true);
    setRefused(false);
    startGuidedAction(deckId, picksOfRun(run))
      .then(async (r) => {
        // A started run is never called refused: a read that fails after `ok` is tried once more, and the run's own poll takes over.
        const read = (last: boolean) => readGuidedStateAction(deckId).catch((e) => { if (last) captureClientError("guided.read", e); return null; });
        const next = r.ok ? (await read(false)) ?? (await read(true)) : null;
        if (!alive.current) return;
        if (next) { setRun(next); } else if (!r.ok) setRefused(true);
      })
      .catch((e) => { captureClientError("guided.start", e); if (alive.current) setRefused(true); })
      .finally(() => { if (alive.current) setStarting(false); });
  }, [deckId, run, starting]);

  return { run, starting, refused, retry, lost };
}
