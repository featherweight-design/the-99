"use client";

// Guided v2 (addendum-guided-wait G1 to G4, proposal; Hugh 2026-12-20: no editing while it builds). While a drafted build runs, the
// deck's page shows the wait in the deck's place, so the player never sees, edits or reads a half-built deck. Its result (done,
// short or failed) shows here once; the open press reveals the deck and marks it seen, so the next visit opens straight on the deck.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { GuidedState } from "../../../lib/guided/store";
import { GuidedRunDialog, GuidedRunPage } from "./guided-run-view";
import { useGuidedRun, type GuidedRun } from "./use-guided-run";

/** Pure: whether the run owns the deck's page. A drafted run that is going, or finished and its result not yet opened. */
export function gateShows(run: GuidedState | null): run is GuidedState {
  return run !== null && run.kind === "draft" && (run.state === "running" || !run.readySeenAt);
}

/** Pure: whether the deck's chips row carries the Guided build mark (M1). A drafted run that landed cards (done or short) and whose
 *  result the player has opened: until then the gate shows it. A failed run built nothing to look back on. */
export function markShows(run: GuidedState | null): run is GuidedState {
  return run !== null && run.kind === "draft" && (run.state === "done" || run.state === "short") && !gateShows(run);
}

/** The deck's drafted run, for the mark in the spine's chips row (both widths) without threading it through the deck shell. */
const GuidedBuildContext = createContext<{ run: GuidedState; deckId: string; deckName: string } | null>(null);

export function GuidedGate({ deckId, deckName, initial, onSeen, children }: {
  deckId: string;
  deckName: string;
  /** The run as the page's server read found it: drawn from the first paint, so the deck never flashes underneath. */
  initial: GuidedState | null;
  /** Writes the run's `readySeenAt` mark (G3); a failed write only means the result shows once more. */
  onSeen: (runId: string) => void;
  children: ReactNode;
}) {
  // The run as the gate last read it: opening the result reveals the deck with its mark, from the finished read, not the first one.
  const [opened, setOpened] = useState<GuidedState | null>(null);
  if (gateShows(initial) && !opened) {
    return <Gate key={initial.id} deckId={deckId} deckName={deckName} initial={initial} onOpen={(run) => { onSeen(run.id); setOpened({ ...run, readySeenAt: new Date() }); }} />;
  }
  const run = opened ?? initial;
  if (!markShows(run)) return <>{children}</>;
  return <GuidedBuildContext.Provider value={{ run, deckId, deckName }}>{children}</GuidedBuildContext.Provider>;
}

/** M1: the deck header's Guided build mark, in the chips row after the bracket chip. A quiet press (the notice tag's read face, its
 *  glyph the builder's own Guided build drawing) that opens the Ready overview again as a look back (M2, M3). Nothing outside a
 *  guided-built deck. */
export function GuidedBuildMark() {
  const ctx = useContext(GuidedBuildContext);
  const [open, setOpen] = useState(false);
  if (!ctx) return null;
  // A finished run reads nothing more: the window draws the stored result, and its retry is never on screen.
  const g: GuidedRun = { run: ctx.run, starting: false, refused: false, retry: () => {}, lost: false };
  return (
    <>
      <button type="button" data-guided-mark aria-haspopup="dialog" aria-label={guidedBuildCopy.mark.aria(ctx.deckName)} onClick={() => setOpen(true)}
        className="relative inline-flex h-[22px] flex-none cursor-pointer items-center gap-[6px] whitespace-nowrap rounded-[6px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] pr-[8px] pl-[6px] font-mono text-[10px] text-[color:var(--fg-muted)] after:absolute after:inset-x-0 after:-inset-y-[11px] after:content-[''] hover:text-[color:var(--fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] md:h-[24px] md:bg-transparent md:pr-[9px] md:pl-[7px] md:text-[11px] md:after:-inset-y-[10px]">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="flex-none text-[color:var(--accent-text)]">
          <rect x="4" y="6" width="11" height="14" rx="2" /><path d="M18.5 3v6M15.5 6h6" />
        </svg>
        {guidedBuildCopy.mark.label}
      </button>
      {/* Portalled: the chips row sits in the header's stacking context, which the deck's sticky bars paint over. */}
      {open && createPortal(<GuidedRunDialog deckId={ctx.deckId} deckName={ctx.deckName} g={g} revisit onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Gate({ deckId, deckName, initial, onOpen }: { deckId: string; deckName: string; initial: GuidedState; onOpen: (run: GuidedState) => void }) {
  const g = useGuidedRun(deckId, initial);
  const router = useRouter();
  // The deck under the gate was read before the build finished: a fresh read, so the open press reveals the built deck.
  const was = useRef(g.run.state);
  useEffect(() => {
    if (was.current === "running" && g.run.state !== "running") router.refresh();
    was.current = g.run.state;
  }, [g.run.state, router]);
  return <GuidedRunPage deckId={deckId} deckName={deckName} g={g} onOpenDeck={() => onOpen(g.run)} />;
}
