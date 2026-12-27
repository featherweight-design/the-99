"use client";

// Create (STATES §5). One field, two buttons, and exactly two reachable
// refusals: an empty name DISABLES `Create` and says nothing, and a duplicate is
// the unique index's answer said in words.
//
// Length is unreachable — the field carries `maxLength`. Control characters are
// STRIPPED on input rather than refused (errata E16): `maxLength` does not stop
// a paste, `validateFolderName` would refuse one, and drawing a third refusal
// for characters the reader cannot see is worse than removing them.
//
// No blur commit anywhere in here. That is the deck header's ruling, and in a
// panel form blur lands before the button's click and double-submits
// (`rename-form.tsx:21-23`).

import { captureClientError } from "../../lib/sentry/capture-client";
import { useId, useRef, useState } from "react";
import { PrimaryButton } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import { useVisualViewportFrame, VV_FRAME } from "../ui/visual-viewport";
import { held, waiting } from "../ui/pending-mark";
import { folderCopy } from "../../lib/copy/folders";
import { FOLDER_NAME_MAX } from "../../lib/decks/folder-name";
import { FLOOR_PHONE } from "../ui/held-height";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";

/** The characters `validateFolderName` refuses: C0, DEL and C1. */
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;

export const stripControlChars = (value: string) => value.replace(CONTROL_CHARS, "");

export function FolderCreateDialog({
  onCreate,
  onDismiss,
}: {
  /** Resolves to a refusal to state, or null when the folder was made. */
  onCreate: (name: string) => Promise<"duplicate" | "invalid" | null>;
  onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);

  // A dismissal mid-flight would unmount the dialog while the write it started
  // goes on to succeed — the reader cancels and gets a folder anyway. Every
  // path is guarded together, which is why the hook is handed this and not
  // `onDismiss` directly.
  const dismiss = () => {
    if (pending) return;
    onDismiss();
  };

  // The name is the dialog's whole job, so its field is ready to type in at open (Hugh, 2026-12-26): the one exception to
  // "only a search field takes focus on its own".
  const field = useRef<HTMLInputElement>(null);
  useDialogA11y(dialog, dismiss, { initialFocusRef: field });
  const drag = useSheetDrag(true, dismiss, { leaves: !pending });
  const inertRef = useInertWhileOpen(true);
  // Its name field raises the keyboard: on the phone the frame is the visible window and the dialog centers in it (ui/visual-viewport.ts).
  const visible = useVisualViewportFrame();

  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const errorId = useId();
  const trimmed = value.trim();
  const canCreate = trimmed.length > 0 && !pending;

  async function submit() {
    if (!canCreate) return;
    setPending(true);
    try {
      const refusal = await onCreate(trimmed);
      // The typed value survives a refusal — R3's rule, and the same reason
      // applies here: a reader who typed a near-miss needs to see it. The two
      // refusals say different things: one names the folder that already has
      // the name, the other cannot.
      if (refusal === "duplicate") setError(folderCopy.create.duplicate(trimmed));
      else if (refusal) setError(folderCopy.create.refused);
      else onDismiss();
    } catch (e) {
      captureClientError("folder.create", e);
      // A thrown action — an outage, a timeout — is not a name refusal, and
      // saying so would tell a reader their perfectly good name is invalid. It
      // must also not leave the field read-only with a dead button.
      setError(folderCopy.create.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div ref={inertRef} className={`fixed inset-0 ${VV_FRAME} z-50 flex flex-col justify-center px-[16px] max-md:justify-end max-md:px-0`} style={visible}>
      <div
        aria-hidden="true"
        onClick={dismiss}
        className="absolute inset-0 bg-[rgba(16,13,10,0.74)]"
      />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={folderCopy.create.heading}
        tabIndex={-1}
        className={`relative z-10 mx-auto flex ${FLOOR_PHONE} max-h-[calc(100dvh-32px)] max-md:max-h-[min(calc(100dvh-32px),calc(var(--vv-h,100dvh)-32px))] w-full max-w-[380px] flex-col gap-[12px] rounded-[14px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-inset)] p-[16px] max-md:max-w-none max-md:rounded-[16px_16px_0_0] max-md:border-x-0 max-md:border-b-0 max-md:pb-[max(16px,env(safe-area-inset-bottom))] anim-sheet-in-phone`}
        style={drag.style}
      >
        <SheetGrabber handlers={drag.handle} className={`${GRAB_AREA} -mt-[16px]`} barClassName="mb-0" />
        <h2 className="m-0 font-display text-[18px] font-semibold text-[color:var(--fg)]">
          {folderCopy.create.heading}
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex grow flex-col gap-[10px]"
        >
          <TextField
            ref={field}
            value={value}
            onChange={(e) => {
              setValue(stripControlChars(e.target.value));
              setError(null);
            }}
            maxLength={FOLDER_NAME_MAX}
            placeholder={folderCopy.create.placeholder}
            aria-label={folderCopy.create.fieldAria}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            readOnly={pending}
            className={`w-full rounded-[8px] px-[11px] py-[9px] font-sans text-[16px] [@media(pointer:fine)]:text-[14px] ${
              error ? "border-[color:var(--danger)]" : ""
            }`}
          />

          {/* An alert, and named by the field: a refusal inserted into a plain
              paragraph is never read, and the reader whose focus is in the
              field is the one who needs it. */}
          {error && (
            <p
              id={errorId}
              role="alert"
              className="m-0 font-mono text-[11px]"
              style={{ color: "var(--critical-fg)" }}
            >
              {error}
            </p>
          )}

          <div className="mt-auto flex justify-end gap-[8px]">
            <button
              type="button"
              {...held(pending)}
              onClick={dismiss}
              className="h-[36px] cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[14px] font-sans text-[13px] text-[color:var(--fg-body)]"
            >
              {folderCopy.create.cancel}
            </button>
            <PrimaryButton
              type="submit"
              disabled={trimmed.length === 0}
              {...waiting(pending)}
              className="h-[36px] rounded-[8px] px-[14px] text-[13px]"
            >
              {folderCopy.create.submit}
            </PrimaryButton>
          </div>
        </form>
      </div>
    </div>
  );
}
