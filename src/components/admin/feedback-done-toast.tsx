"use client";

// Feedback's triage toast (admin redesign A6). Mark done is Instant: the row leaves Open at the press and this receipt
// holds one Undo, which reopens it. A refused write (the row is already back) reads as a plain alert. The shared toast
// at the app-wide slot, its window held on hover, focus and an undo in flight; lost on a navigation, as every admin
// toast is.

import { useRef, useState } from "react";
import { feedbackAdminCopy } from "../../lib/copy/admin";
import { ToastFrame, useToastClock } from "../collection/edit-toast";
import { waiting } from "../ui/pending-mark";

const t = feedbackAdminCopy.triage.toast;

export type TriageToast =
  | { kind: "done"; id: string; name: string | null }
  | { kind: "reopened"; id: string }
  | { kind: "refused"; id: string };

export function FeedbackDoneToast({ toast, onUndo, onDone }: { toast: TriageToast; onUndo: (id: string) => Promise<boolean>; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [phase, setPhase] = useState<"shown" | "undoing" | "undone" | "failed">("shown");
  useToastClock(ref, !hover && !focus && phase !== "undoing", onDone);

  async function undo() {
    if (phase !== "shown" && phase !== "failed") return;
    setPhase("undoing");
    // A refused Undo says so in the toast and keeps Undo to try again (W4: the row is off the page).
    setPhase((await onUndo(toast.id)) ? "undone" : "failed");
  }

  const title =
    toast.kind === "refused"
      ? t.refused
      : toast.kind === "reopened" || phase === "undone"
        ? t.undone
        : phase === "failed"
          ? t.undoRefused
        : toast.name
          ? t.done(toast.name)
          : t.doneSignedOut;
  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role={toast.kind === "refused" || phase === "failed" ? "alert" : "status"}
      placement="center"
      kind={`feedback-${toast.kind}`}
      onHold={(k, on) => (k === "hover" ? setHover : setFocus)(on)}
      title={<span className="ph-no-capture">{title}</span>}
      actions={
        toast.kind === "done" && phase !== "undone" ? (
          <button
            type="button"
            {...waiting(phase === "undoing")}
            onClick={undo}
            className="min-h-[44px] cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2"
          >
            {t.undo}
          </button>
        ) : undefined
      }
    />
  );
}
