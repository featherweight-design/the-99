"use client";

// The guided build's line on the deck's page (G6, STATES "Deck tile / page"): `Sharpening toward X · 0:05` while the run is going, after the
// player left the window, and a short or failed run's line for a day after it. It reads the run itself, so the deck page's cached payload
// never carries it; a deck with no run, or a run that kept its charge, draws nothing. A press opens the run's window.
import { useEffect, useState } from "react";
import { readGuidedStateAction } from "../../../app/decks/guided-actions";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { GUIDED_LINE_HOURS } from "../../../lib/guided/constants";
import type { GuidedState } from "../../../lib/guided/store";
import { GuidedRunDialog } from "./guided-run-view";
import { useGuidedRun } from "./use-guided-run";
import { useClock } from "../precons/upgrade/wait-view";
import { stageRow } from "../../../lib/guided/stages";
import { mirrorUrl } from "../../../lib/url/mirror";

const copy = guidedBuildCopy.line;

/** Pure: whether the deck's page draws a line for this run. */
export function lineShows(run: GuidedState, now: number): boolean {
  if (run.state === "running") return true;
  if (run.state === "done") return false;
  return now - run.createdAt.getTime() < GUIDED_LINE_HOURS * 3_600_000;
}

/** The line when the deck was created but its guided run was refused at the start (`?guided=refused`): same shape and face as the failed line, nothing to open. */
export function RefusedLine() {
  return (
    <div data-testid="guided-refused-line" className="mx-auto flex w-full max-w-[1400px] items-center gap-[12px] border-b border-solid border-b-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[16px] py-[8px] md:px-[24px]">
      <p role="alert" className="m-0 min-w-0 flex-1 font-mono text-[11.5px] leading-[1.5]" style={{ color: "var(--warning)" }}>{copy.refused}</p>
    </div>
  );
}

export function GuidedRunLine({ deckId, deckName, refused = false, watch = false }: { deckId: string; deckName: string; refused?: boolean; /** P5 (proposal): landed straight from Create with the run started: open its wait once. */ watch?: boolean }) {
  const [initial, setInitial] = useState<GuidedState | null>(null);
  // The refused line waits for the read: a deck that does have a run must not flash it.
  const [read, setRead] = useState(false);
  useEffect(() => {
    let live = true;
    readGuidedStateAction(deckId).then((r) => { if (live) { if (r) setInitial(r); setRead(true); } }, () => { if (live) setRead(true); });
    return () => { live = false; };
  }, [deckId]);
  return (
    <>
      {refused && read && !initial && <RefusedLine />}
      {initial ? <Line key={initial.id} deckId={deckId} deckName={deckName} initial={initial} watch={watch} /> : null}
    </>
  );
}

function Line({ deckId, deckName, initial, watch }: { deckId: string; deckName: string; initial: GuidedState; watch: boolean }) {
  const g = useGuidedRun(deckId, initial);
  // P5: the wait opens by itself only on the landing from Create, and only while the run is going; the param leaves the address
  // bar so a reload or Back to the page draws the line, not the window.
  const [open, setOpen] = useState(() => watch && initial.state === "running");
  useEffect(() => {
    if (watch) mirrorUrl(window.location.pathname);
  }, [watch]);
  const [now] = useState(() => Date.now());
  const { run } = g;
  // A run that finishes while the window is shut retires its line; while it is open the window stays, and shows the result.
  if (!open && !lineShows(run, now)) return null;
  return (
    <>
      {lineShows(run, now) && <LineRow run={run} onOpen={() => setOpen(true)} />}
      {open && <GuidedRunDialog deckId={deckId} deckName={deckName} g={g} onClose={() => setOpen(false)} />}
    </>
  );
}

function RunningText({ run }: { run: GuidedState }) {
  const clock = useClock(run.createdAt.getTime());
  // Guided v2 (addendum-guided-wait P2): the step the run is on, so a player who left sees how far it got.
  if (run.stage) {
    const st = guidedBuildCopy.run.staged.steps[stageRow(run.stage)];
    const name = typeof st.now === "function" ? st.now(run.commanderName ?? guidedBuildCopy.run.staged.commander) : st.now;
    return <>{copy.stage(name, clock)}</>;
  }
  return <>{copy.running(run.strategyLabel, clock)}</>;
}

function LineRow({ run, onOpen }: { run: GuidedState; onOpen: () => void }) {
  const failed = run.state === "failed";
  return (
    <div data-testid="guided-run-line" className="mx-auto flex w-full max-w-[1400px] items-center gap-[12px] border-b border-solid border-b-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[16px] py-[8px] md:px-[24px]">
      <p role={run.state === "running" ? undefined : failed ? "alert" : "status"} className="m-0 min-w-0 flex-1 font-mono text-[11.5px] leading-[1.5]" style={failed ? { color: "var(--warning)" } : { color: "var(--fg-body)" }}>
        {run.state === "running" ? <RunningText run={run} /> : failed ? copy.failed(run.strategyLabel) : copy.short(run.strategyLabel)}
      </p>
      <button type="button" onClick={onOpen} className="flex min-h-[44px] flex-none cursor-pointer items-center border-0 bg-transparent px-[2px] font-sans text-[12.5px] font-medium text-[color:var(--accent-text)] md:min-h-0">{copy.open}</button>
    </div>
  );
}
