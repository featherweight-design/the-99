"use client";

// Show and Hide (Admin R3, D5, boards A1, A2, B1, B2): one control that reads Show, then Hide in the accent while the
// account is revealed. 32 tall from `md`, 44 on the phone. A Show still in flight holds its pressed state and leaves
// the row masked; a failed one raises the view's toast (D13).

import { useRef, useState } from "react";
import { adminMaskCopy } from "../../lib/copy/admin";
import { ToastFrame, useToastClock } from "../collection/edit-toast";
import { waiting } from "../ui/pending-mark";
import type { RevealFailure } from "./use-reveal";

const copy = adminMaskCopy.reveal;

export function ShowButton({
  on,
  pending,
  label,
  onShow,
  onHide,
  className = "",
}: {
  on: boolean;
  pending: boolean;
  /** The masked name, so a reader of the button knows whose Show it is. */
  label: string;
  onShow: () => void;
  onHide: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on || pending}
      aria-label={`${on ? copy.hide : copy.show} ${label}`}
      data-pending={pending ? "" : undefined}
      {...waiting(pending)}
      onClick={pending ? undefined : on ? onHide : onShow}
      className={`flex-none rounded-[8px] border border-solid bg-transparent font-sans text-[13px] max-md:h-[44px] max-md:min-w-[64px] max-md:px-[14px] md:h-[32px] md:px-[12px] ${
        on || pending ? "border-[color:var(--accent)] text-[color:var(--accent-text)]" : "border-[color:var(--border-strong)] text-[color:var(--fg)]"
      } ${className}`}
    >
      {on ? copy.hide : copy.show}
    </button>
  );
}

/** D13: a failed Show, centre placement, `role="alert"`, with `Try again`. */
export function RevealFailedToast({ failure, onRetry, onDone }: { failure: RevealFailure; onRetry: () => void; onDone: () => void }) {
  return <FailedToast kind="reveal-failed" title={copy.failed(failure.masked)} onRetry={onRetry} onDone={onDone} />;
}

/**
 * D13's toast, for a failed Show or a failed lookup: centre placement, `role="alert"`, `Try again`, and the shared
 * window (call 5), held while it is hovered or holds focus. The caller keys it per failure, so a new one starts the
 * whole window with no hold carried over.
 */
export function FailedToast({ kind, title, onRetry, onDone }: { kind: string; title: string; onRetry: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useToastClock(ref, !hover && !focus, onDone);
  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role="alert"
      placement="center"
      kind={kind}
      onHold={(k, on) => (k === "hover" ? setHover : setFocus)(on)}
      title={title}
      actions={
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] flex-none cursor-pointer border-0 bg-transparent px-[12px] text-[13.5px] font-semibold text-[color:var(--accent-text)] underline underline-offset-2"
        >
          {copy.tryAgain}
        </button>
      }
    />
  );
}
