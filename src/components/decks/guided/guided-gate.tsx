"use client";

// Guided v2 (addendum-guided-wait G1 to G4, proposal; Hugh 2026-12-20: no editing while it builds). While a drafted build runs, the
// deck's page shows the wait in the deck's place, so the player never sees, edits or reads a half-built deck. Its result (done,
// short or failed) shows here once; the open press reveals the deck and marks it seen, so the next visit opens straight on the deck.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { GuidedState } from "../../../lib/guided/store";
import { GuidedRunPage } from "./guided-run-view";
import { useGuidedRun } from "./use-guided-run";

/** Pure: whether the run owns the deck's page. A drafted run that is going, or finished and its result not yet opened. */
export function gateShows(run: GuidedState | null): run is GuidedState {
  return run !== null && run.kind === "draft" && (run.state === "running" || !run.readySeenAt);
}

export function GuidedGate({ deckId, deckName, initial, onSeen, children }: {
  deckId: string;
  deckName: string;
  /** The run as the page's server read found it: drawn from the first paint, so the deck never flashes underneath. */
  initial: GuidedState | null;
  /** Writes the run's `readySeenAt` mark (G3); a failed write only means the result shows once more. */
  onSeen: (runId: string) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (!gateShows(initial) || open) return <>{children}</>;
  return <Gate key={initial.id} deckId={deckId} deckName={deckName} initial={initial} onOpen={() => { onSeen(initial.id); setOpen(true); }} />;
}

function Gate({ deckId, deckName, initial, onOpen }: { deckId: string; deckName: string; initial: GuidedState; onOpen: () => void }) {
  const g = useGuidedRun(deckId, initial);
  const router = useRouter();
  // The deck under the gate was read before the build finished: a fresh read, so the open press reveals the built deck.
  const was = useRef(g.run.state);
  useEffect(() => {
    if (was.current === "running" && g.run.state !== "running") router.refresh();
    was.current = g.run.state;
  }, [g.run.state, router]);
  return <GuidedRunPage deckId={deckId} deckName={deckName} g={g} onOpenDeck={onOpen} />;
}
