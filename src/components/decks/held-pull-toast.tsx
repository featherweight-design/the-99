"use client";
// Pull these' receipt (held copies P3): "12 pulled from Elves" and one Undo, title only. A receipt in the deck stack, the
// shape `PartnerAddUndoToast` has. The pressed row left the to-do card with the pull, so a keyboard reader lands on Undo
// (K6). Undo is Waits: it keeps its word and draws the busy edge while the write runs (pending pattern K2/K4), and
// "Undoing…" is spoken only. Undone, it reads "12 back in Elves"; refused or thrown, it becomes the deck's refusal alert,
// naming the deck (W4). Held on hover, focus and an undo in flight; lost on a reload: nothing is stored.

import { useEffect, useRef, useState } from "react";
import { undoPullCardsFromDeck } from "../../app/decks/actions";
import { availabilityCopy } from "../../lib/copy/availability";
import type { PulledCard } from "../../lib/decks/pull-many";
import { captureClientError } from "../../lib/sentry/capture-client";
import { ToastFrame, useToastClock } from "../collection/edit-toast";
import { BUSY_HOST, BusyEdge, waiting } from "../ui/pending-mark";
import { DeckRefusalToast } from "./token-refusal-toast";

const h = availabilityCopy.deckSummary.heldIn;

type Phase = "shown" | "undoing" | "undone" | { refused: string };

export function HeldPullToast({ sourceDeckId, askingDeckId, deckName, pulled, onDone }: {
  sourceDeckId: string;
  askingDeckId: string;
  deckName: string;
  pulled: PulledCard[];
  onDone: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<Phase>("shown");
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useToastClock(ref, !hover && !focus && phase !== "undoing" && typeof phase === "string", onDone);
  // From the page's body, or from the pressed row: it is still mounted when this toast mounts, and leaves with the pull
  // once the refresh lands (K6).
  useEffect(() => {
    const at = document.activeElement;
    if (at === null || at === document.body || at.closest("[data-held-row]")) undoRef.current?.focus({ preventScroll: true });
  }, []);

  async function undo() {
    if (phase !== "shown") return;
    setPhase("undoing");
    try {
      const result = await undoPullCardsFromDeck(sourceDeckId, askingDeckId, pulled);
      setPhase(result.ok ? "undone" : { refused: result.message });
      // Undo leaves with the undone receipt: the reader stays on the toast, at its close button, not the page's top.
      if (result.ok) requestAnimationFrame(() => ref.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true }));
    } catch (e) {
      captureClientError("deck.pull-held-undo", e);
      // The answer was lost: say it was refused rather than claim the cards are back.
      setPhase({ refused: h.undoRefused(deckName) });
    }
  }

  if (typeof phase === "object") {
    return <DeckRefusalToast kind="held-pull-undo-refused" title={phase.refused} onDone={onDone} />;
  }
  const count = pulled.length;
  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role="status"
      placement="deck"
      kind="receipt"
      title={phase === "undone" ? h.undone(count, deckName) : h.toast(count, deckName)}
      onHold={(kind, on) => (kind === "hover" ? setHover : setFocus)(on)}
      actions={phase !== "undone" ? (
        <button
          ref={undoRef}
          type="button"
          data-held-pull-undo=""
          {...waiting(phase === "undoing")}
          onClick={() => void undo()}
          className={`${BUSY_HOST} min-h-[44px] cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2`}
        >
          {h.undo}
          {phase === "undoing" ? <span className="sr-only">{h.undoing}</span> : null}
          <BusyEdge busy={phase === "undoing"} />
        </button>
      ) : undefined}
    />
  );
}
