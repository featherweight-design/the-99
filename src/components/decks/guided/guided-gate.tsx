"use client";

// Guided v2 (addendum-guided-wait G1 to G4, proposal; Hugh 2026-12-20: no editing while it builds). While a drafted build runs, the
// deck's page shows the wait in the deck's place, so the player never sees, edits or reads a half-built deck. Its result (done,
// short or failed) shows here once; the open press reveals the deck and marks it seen, so the next visit opens straight on the deck.
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { captureClientError } from "../../../lib/sentry/capture-client";
import type { GuidedState } from "../../../lib/guided/store";
import { GuidedRunDialog, GuidedRunPage } from "./guided-run-view";
import { useGuidedRun, type GuidedRun } from "./use-guided-run";

/** Pure: whether the run owns the deck's page. A drafted run that is going, or finished and its result not yet opened. */
export function gateShows(run: GuidedState | null): run is GuidedState {
  return run !== null && run.kind === "draft" && (run.state === "running" || !run.readySeenAt);
}

/** Pure: whether the deck's ⋯ menu carries How it was built (M1). A drafted run that landed cards (done or short) and whose
 *  result the player has opened: until then the gate shows it. A failed run built nothing to look back on. */
export function markShows(run: GuidedState | null): run is GuidedState {
  return run !== null && run.kind === "draft" && (run.state === "done" || run.state === "short") && !gateShows(run);
}

/** The look-back window's opener, for the header's ⋯ menu (both widths) without threading it through the deck shell. */
const GuidedBuildContext = createContext<{ open: () => void } | null>(null);

export function GuidedGate({ deckId, deckName, initial, onSeen, children }: {
  deckId: string;
  deckName: string;
  /** The run as the page's server read found it: drawn from the first paint, so the deck never flashes underneath. */
  initial: GuidedState | null;
  /** Writes the run's `readySeenAt` mark (G3); a failed write only means the result shows once more. */
  onSeen: (runId: string) => Promise<void> | void;
  children: ReactNode;
}) {
  // The run as the gate last read it: opening the result reveals the deck with its mark, from the finished read, not the first one.
  const [opened, setOpened] = useState<GuidedState | null>(null);
  if (gateShows(initial) && !opened) {
    const open = (run: GuidedState) => {
      void Promise.resolve(onSeen(run.id)).catch((err: unknown) => captureClientError("guided.seen", err));
      setOpened({ ...run, readySeenAt: new Date() });
    };
    return <Gate key={initial.id} deckId={deckId} deckName={deckName} initial={initial} onOpen={open} />;
  }
  const run = opened ?? initial;
  return <Landed revealed={opened !== null} run={run} deckId={deckId} deckName={deckName}>{children}</Landed>;
}

/** The deck under the gate. Open unmounted the press: focus goes to the deck's own heading, as other self-unmounting presses do. */
function Landed({ revealed, run, deckId, deckName, children }: { revealed: boolean; run: GuidedState | null; deckId: string; deckName: string; children: ReactNode }) {
  useEffect(() => {
    if (!revealed) return;
    const h = document.querySelector<HTMLElement>("main h1");
    if (!h) return;
    if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
    h.focus();
  }, [revealed]);
  if (!markShows(run)) return <>{children}</>;
  return <OverviewProvider run={run} deckId={deckId} deckName={deckName}>{children}</OverviewProvider>;
}

/** M1 (R5): the deck header's ⋯ menu reads this for its How it was built row; null outside a guided-built deck (and on every tile). */
export function useGuidedBuildOverview(): (() => void) | null {
  return useContext(GuidedBuildContext)?.open ?? null;
}

/** Holds the look-back window (M2, M3) for the deck under it. */
function OverviewProvider({ run, deckId, deckName, children }: { run: GuidedState; deckId: string; deckName: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // A finished run reads nothing more: the window draws the stored result, and its retry is never on screen.
  const g: GuidedRun = { run, starting: false, refused: false, retry: () => {}, lost: false };
  return (
    <GuidedBuildContext.Provider value={{ open: () => setOpen(true) }}>
      {children}
      {/* Portalled: the menu sits in the header's stacking context, which the deck's sticky bars paint over. */}
      {/* Its own CardDetailProvider: this provider sits above the deck shell's, so the plan's cards need one to open. */}
      {open && createPortal(
        <CardDetailProvider deckId={deckId} deckName={deckName}>
          <GuidedRunDialog deckId={deckId} deckName={deckName} g={g} revisit onClose={() => setOpen(false)} />
        </CardDetailProvider>,
        document.body,
      )}
    </GuidedBuildContext.Provider>
  );
}
function Gate({ deckId, deckName, initial, onOpen }: { deckId: string; deckName: string; initial: GuidedState; onOpen: (run: GuidedState) => void }) {
  const g = useGuidedRun(deckId, initial);
  const router = useRouter();
  // The deck under the gate was read before the build finished: a fresh read, so the open press reveals the built deck.
  const was = useRef(g.run.state);
  const [refreshing, startRefresh] = useTransition();
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (was.current === "running" && g.run.state !== "running") startRefresh(() => router.refresh());
    was.current = g.run.state;
  }, [g.run.state, router]);
  // Open pressed before the fresh read landed waits for it, so the deck it reveals is the built one, never the free build (G1).
  useEffect(() => {
    if (asked && !refreshing) onOpen(g.run);
  }, [asked, refreshing, onOpen, g.run]);
  // The deck's own CardDetailProvider is inside the deck shell this replaces: the result's card names and plan art open details too.
  return (
    <CardDetailProvider deckId={deckId} deckName={deckName}>
      <GuidedRunPage deckId={deckId} deckName={deckName} g={g} onOpenDeck={() => setAsked(true)} opening={asked && refreshing} />
    </CardDetailProvider>
  );
}
