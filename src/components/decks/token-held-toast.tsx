"use client";
// The receipt after `I have one` lands on a token (walkthrough 8.12a): what was marked and one Undo, the shape the partner
// add's toast has (`partner-add-undo-toast.tsx`). A receipt in the deck stack while it holds the Undo, and the shipped token
// refusal (`role="alert"`) when the undo is refused or throws. The window is held on hover, focus and an undo in flight;
// a reload or a navigation loses it, nothing is stored. The Undo is the caller's write, so this toast knows nothing of how
// a token is held.

import { useRef, useState } from "react";
import { tokensCopy } from "../../lib/copy/tokens";
import { captureClientError } from "../../lib/sentry/capture-client";
import { ToastFrame, useToastClock } from "../collection/edit-toast";
import { SteadyLabel } from "../ui/steady-label";
import { DeckRefusalToast } from "./token-refusal-toast";

const c = tokensCopy.row;

type Phase = "shown" | "undoing" | "undone" | "refused";

export function TokenHeldToast({
  name, undo, onDone,
}: {
  name: string;
  /** Unmarks the token: the same write the pressed mark's own second press makes. */
  undo: () => Promise<{ ok: boolean }>;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("shown");
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useToastClock(ref, !hover && !focus && phase !== "undoing" && phase !== "refused", onDone);

  async function run() {
    if (phase !== "shown") return;
    setPhase("undoing");
    try {
      const r = await undo();
      setPhase(r.ok ? "undone" : "refused");
    } catch (e) {
      captureClientError("token.held-undo", e);
      // The answer was lost: say it was refused rather than claim the token is unmarked.
      setPhase("refused");
    }
  }

  if (phase === "refused") return <DeckRefusalToast kind="token-held-undo-refused" title={c.refused} detail={c.refusedDetail(name)} onDone={onDone} />;
  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role="status"
      placement="deck"
      kind="receipt"
      title={phase === "undone" ? c.heldUndone(name) : c.heldReceipt(name)}
      onHold={(kind, on) => (kind === "hover" ? setHover : setFocus)(on)}
      actions={phase === "shown" || phase === "undoing" ? (
        <button
          type="button"
          disabled={phase === "undoing"}
          onClick={run}
          className="min-h-[44px] cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2"
        >
          <SteadyLabel hold={[c.heldUndo, c.heldUndoing]}>{phase === "undoing" ? c.heldUndoing : c.heldUndo}</SteadyLabel>
        </button>
      ) : undefined}
    />
  );
}
