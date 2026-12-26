"use client";
// The tray: every edit made so far (across pages and reloads), one Open pull request, and what happened after it.
// A panel over the bar's corner on desktop, a bottom sheet on a phone.
import { useEffect, useRef } from "react";
import { copyEditorCopy } from "../../lib/copy/copy-editor";
import type { Edit } from "../../lib/copy-editor/edits";
import { keyLabel } from "../../lib/copy-editor/key-label";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { REPO } from "../../lib/copy-editor/github";
import { waiting } from "../ui/pending-mark";
import { SteadyLabel } from "../ui/steady-label";
import { outlineButton, primaryButton } from "./buttons";
import { focusDoor } from "./chrome";
import { OVERLAY_ATTR } from "./scan";
import type { Sub } from "./use-submission";
import { FLOOR_PHONE } from "../ui/held-height";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";

const t = copyEditorCopy.tray;
const RUNS_URL = `https://github.com/${REPO}/actions/workflows/copy-edit.yml`;

export type TrayProps = {
  edits: readonly Edit[];
  rows: readonly EditorRow[] | null;
  sub: Sub;
  /** The mode is on. Off, the desktop page stays usable beside the panel, so its backdrop lets clicks through. */
  modeOn: boolean;
  /** A line editor is open over the tray: Escape is its, not the tray's. */
  covered: boolean;
  onEdit: (key: string) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
  onSubmit: () => void;
  onClose: () => void;
};


const linkClass = outlineButton;
const primaryClass = primaryButton;

export function Tray({ edits, rows, sub, modeOn, covered, onEdit, onRemove, onClear, onSubmit, onClose }: TrayProps) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useSheetDrag(!covered, onClose);
  // Focus goes in on open and back to what had it on close.
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus();
    return () => {
      // The notice's buttons unmount as the tray opens, so with no opener left the door gets the focus.
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) opener.focus();
      else focusDoor();
    };
  }, []);

  // Esc closes the tray wherever the focus is (a button that just went disabled drops it), and no menu or sheet under it: caught on
  // the way down, before theirs. An editor opened over the tray takes its own Esc.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (covered || e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, covered]);

  const sentView = sub.phase === "sent" && edits.length === 0;
  const submitting = sub.phase === "submitting";
  const failed = sub.phase === "failed" ? sub : null;
  const byKey = new Map((rows ?? []).map((r) => [r.key, r]));
  const staleKeys = new Set(failed?.kind === "stale" ? failed.keys : []);
  const ruleKeys = new Set(failed?.kind === "rule" || failed?.kind === "invalid" ? failed.keys : []);

  return (
    <div {...{ [OVERLAY_ATTR]: "" }}>
      <div aria-hidden onClick={onClose} className={`fixed inset-0 z-[103] bg-[rgba(8,6,4,0.55)] md:bg-transparent ${modeOn ? "" : "md:pointer-events-none"}`} />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label={t.region}
        className={`fixed inset-x-0 bottom-0 z-[104] ${FLOOR_PHONE} max-h-[85dvh] max-md:flex max-md:flex-col max-md:*:shrink-0 overflow-y-auto rounded-t-[20px] border border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] p-4 shadow-[var(--modal-shadow)] outline-none md:inset-x-auto md:bottom-[84px] md:right-6 md:max-h-[70dvh] md:w-[420px] md:rounded-[14px]`}
        style={drag.style}
      >
        <SheetGrabber handlers={drag.handle} className={GRAB_AREA} barClassName="mb-[10px]" />
        {sentView ? (
          <Sent sub={sub} onClose={onClose} />
        ) : (
          <>
            <div className="mb-3 flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-medium text-[color:var(--fg)]">{t.title(edits.length)}</div>
                <p className="text-[12px] text-[color:var(--fg-muted)]">{t.sub}</p>
              </div>
              <button type="button" aria-label={t.close} onClick={onClose} className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[color:var(--fg-muted)]">
                ✕
              </button>
            </div>
            {failed && (
              <div role="alert" className="mb-3 rounded-[10px] border border-[color:var(--danger)] px-3 py-2 text-[13px] text-[color:var(--danger)]">
                {failed.kind === "stale" ? t.failed.stale(failed.keys.length) : failed.kind === "invalid" ? t.failed.invalid(failed.reason ?? "") : t.failed[failed.kind]}
                {failed.runUrl && (
                  <>
                    {" "}
                    <a href={failed.runUrl} target="_blank" rel="noreferrer" className="underline">
                      {t.run}
                    </a>
                  </>
                )}
              </div>
            )}
            {edits.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-[color:var(--fg-muted)]">{t.empty}</p>
            ) : (
              <ul className={`flex flex-col gap-2 ${submitting ? "pointer-events-none" : ""}`} aria-busy={submitting}>
                {edits.map((e) => {
                  const { file, path } = keyLabel(e.key);
                  const row = byKey.get(e.key);
                  const stale = staleKeys.has(e.key);
                  const reason = stale ? (row ? t.stale : t.unknown) : ruleKeys.has(e.key) ? (row && !row.readOnly ? t.rule : t.unknown) : null;
                  return (
                    <li key={e.key} className={`rounded-[10px] border px-3 py-2 ${reason ? "border-[color:var(--danger)]" : "border-[color:var(--border-strong)]"}`}>
                      <div className="truncate font-[family-name:var(--font-mono)] text-[11px] text-[color:var(--fg-faint)]">
                        {file} · {path}
                      </div>
                      <div className="text-[13px] whitespace-pre-line text-[color:var(--fg-faint)] line-through">{e.from}</div>
                      <div className="text-[14px] whitespace-pre-line text-[color:var(--fg)]">{e.to}</div>
                      {reason && <div className="mt-1 text-[12px] text-[color:var(--danger)]">{reason}</div>}
                      <div className="mt-1 flex gap-3 text-[12px]">
                        {row && !row.readOnly && (
                          <button type="button" onClick={() => onEdit(e.key)} className="text-[color:var(--accent-text)] underline">
                            {t.edit}
                          </button>
                        )}
                        <button type="button" onClick={() => onRemove(e.key)} className="text-[color:var(--fg-muted)] underline">
                          {t.remove}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex items-center gap-2 max-md:mt-auto max-md:pt-4 md:mt-4">
              {submitting ? (
                <span role="status" className="mr-auto text-[12px] text-[color:var(--fg-muted)]">
                  {t.working}
                </span>
              ) : (
                <button type="button" disabled={edits.length === 0} onClick={onClear} className="mr-auto text-[13px] text-[color:var(--fg-muted)] underline disabled:opacity-50">
                  {t.clear}
                </button>
              )}
              <button type="button" disabled={edits.length === 0} {...waiting(submitting)} onClick={() => (submitting ? undefined : onSubmit())} className={`${primaryClass} flex items-center gap-2`}>
                <SteadyLabel hold={[t.submit, t.submitting, t.retry]}>{submitting ? t.submitting : failed ? t.retry : t.submit}</SteadyLabel>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Sent({ sub, onClose }: { sub: Sub; onClose: () => void }) {
  if (sub.phase !== "sent") return null;
  const { pr, branch, count, lagging } = sub;
  return (
    <>
      <div className="mb-1 flex items-center gap-2">
        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-[color:var(--success)] text-[13px] text-[color:var(--bg)]">
          ✓
        </span>
        <div className="text-[15px] font-medium text-[color:var(--fg)]">{pr ? t.opened(pr.number) : t.onItsWay}</div>
      </div>
      <p className="mb-1 break-words font-[family-name:var(--font-mono)] text-[11px] text-[color:var(--fg-faint)]">{branch}</p>
      <p role="status" className="mb-4 text-[13px] text-[color:var(--fg-muted)]">
        {pr ? t.openedBody(count, branch) : lagging ? t.noPr : t.onItsWayBody(count, branch)}
      </p>
      <div className="flex justify-end gap-2 max-md:mt-auto">
        {pr ? (
          <a href={pr.url} target="_blank" rel="noreferrer" className={linkClass}>
            {t.github}
          </a>
        ) : (
          lagging && (
            <a href={RUNS_URL} target="_blank" rel="noreferrer" className={linkClass}>
              {t.run}
            </a>
          )
        )}
        <button type="button" onClick={onClose} className={primaryClass}>
          {t.done}
        </button>
      </div>
    </>
  );
}
