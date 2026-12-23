"use client";
// Export collection (collection export handoff R2, calls X1 to X8): the deck Export dialog's chrome (`export-dialog.tsx`),
// a modal at md and a bottom sheet on the phone. Its body says what the file holds (counts, the file's columns, the Type
// column); its foot is one primary press, Download CSV.
//
// Download CSV is a Waits press (press registry): the file is the server's answer. The press draws the busy edge at once,
// label kept, nothing dims and nothing is natively disabled; a second press while it waits is ignored. Past 2 s a line beside
// it says a big collection takes a few seconds. On the answer the browser saves the file and the line names it. A refusal is a
// `MutationError` line under the press (error placement W1: pressed in a modal, answered in it). Closing while it waits
// aborts the fetch and draws nothing.

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { inertExemptProps, useInertWhileOpen } from "../../lib/a11y/inert-page";
import { collectionExportCopy as x } from "../../lib/copy/collection-export";
import { EXPORT_HEADER } from "../../lib/collection/export-csv";
import { downloadCollection as defaultDownload, type SavedExport } from "../../lib/collection/export-client";
import { captureClientError } from "../../lib/sentry/capture-client";
import { MutationError } from "../ui/mutation-error";
import { useTallest } from "../ui/tallest";
import { PrimaryButton } from "../ui/button";
import { BUSY_HOST, BusyEdge, waiting } from "../ui/pending-mark";
import { TOUCH_HIT } from "../ui/touch-hit";
import { SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";
import { captureEngagement } from "../../lib/analytics/posthog";

export const SLOW_MS = 2000;
/** Saved with its skipped-tokens line, the tallest state, which the dialog opens at; `filtered` adds a line of its own. */
const SAVED_WIDE = { all: 374, filtered: 401 };
const SAVED_PHONE = { all: 390, filtered: 437 };

type State = { at: "idle" } | { at: "busy"; slow: boolean } | { at: "saved"; saved: SavedExport } | { at: "refused" };
export type ExportCounts = { cards: number; tokens: number };

export function CollectionExportDialog({
  counts,
  filtered = false,
  onClose,
  returnFocusRef,
  download = defaultDownload,
}: {
  counts: ExportCounts;
  /** Filters or a search are on in Cards: the file still holds the whole collection, and the dialog says so. */
  filtered?: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  download?: (signal: AbortSignal) => Promise<SavedExport>;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const wideRef = useRef<HTMLDivElement | null>(null);
  const phoneRef = useRef<HTMLDivElement | null>(null);
  const holds = filtered ? "filtered" : "all";
  useTallest(wideRef, true, SAVED_WIDE[holds]);
  useTallest(phoneRef, true, SAVED_PHONE[holds]);
  const flight = useRef<AbortController | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, setState] = useState<State>({ at: "idle" });
  const busy = state.at === "busy";

  // Closing from any door (✕, Esc, the scrim) ends the request and draws nothing.
  const close = useCallback(() => {
    flight.current?.abort();
    onClose();
  }, [onClose]);
  useDialogA11y(dialogRef, close, { lockScroll: true, returnFocusRef });
  const drag = useSheetDrag(true, close);
  const inertRef = useInertWhileOpen(true);
  const host = useCallback(
    (el: HTMLDivElement | null) => {
      dialogRef.current = el;
      inertRef(el);
    },
    [inertRef],
  );
  useEffect(
    () => () => {
      flight.current?.abort();
      if (slowTimer.current) clearTimeout(slowTimer.current);
    },
    [],
  );

  async function press() {
    if (busy) return;
    const controller = new AbortController();
    flight.current = controller;
    setState({ at: "busy", slow: false });
    slowTimer.current = setTimeout(() => setState((s) => (s.at === "busy" ? { at: "busy", slow: true } : s)), SLOW_MS);
    try {
      const saved = await download(controller.signal);
      if (controller.signal.aborted) return;
      captureEngagement("feature_used", { feature: "cards_export" });
      setState({ at: "saved", saved });
    } catch (e) {
      if (controller.signal.aborted) return;
      captureClientError("collection.export", e);
      setState({ at: "refused" });
    } finally {
      if (slowTimer.current) clearTimeout(slowTimer.current);
    }
  }

  const status = "m-0 font-mono text-[11px] leading-[1.5] text-[color:var(--fg-faint)] [overflow-wrap:anywhere]";
  const body = (phone: boolean) => (
    <>
      <div className="flex flex-none items-center justify-between" style={{ padding: phone ? "8px 18px 14px" : "20px 24px 16px", borderBottom: phone ? "1px solid var(--border)" : undefined }}>
        <div>
          <p className="m-0 font-display font-bold text-[color:var(--fg)]" style={{ fontSize: phone ? 19 : 22 }}>
            {x.title}
          </p>
          {!phone && <p className="m-0 mt-[3px] font-mono text-[11px] text-[color:var(--fg-faint)]">{x.sub}</p>}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={x.closeAria}
          className={
            phone
              ? `${TOUCH_HIT} border-none bg-transparent text-[17px] text-[color:var(--fg-faint)]`
              : "-mr-[8px] flex h-[36px] w-[36px] cursor-pointer items-center justify-center border-none bg-transparent text-[15px] text-[color:var(--fg-muted)]"
          }
        >
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{ padding: phone ? "14px 18px" : "0 24px 18px" }}>
        <p className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-muted)]">{x.line(counts.cards, counts.tokens)}</p>
        {filtered ? <p className="m-0 mt-[6px] text-[13.5px] leading-[1.55] text-[color:var(--fg-muted)]">{x.whole}</p> : null}
        <p className="m-0 mt-[14px] font-mono text-[10.5px] uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">{x.columns}</p>
        <pre
          className="m-0 mt-[6px] whitespace-pre-wrap rounded-[10px] bg-[color:var(--bg)] font-mono text-[color:var(--fg-body)] [border:1px_solid_var(--border)]"
          style={{ fontSize: phone ? 11.5 : 12.5, lineHeight: 1.8, padding: phone ? "12px 14px" : "14px 16px" }}
        >
          {EXPORT_HEADER.join(", ")}
        </pre>
        <p className="m-0 mt-[8px] text-[12.5px] leading-[1.45] text-[color:var(--fg-muted)]">{x.typeNote}</p>
      </div>
      <div className="flex-none" style={{ borderTop: "1px solid var(--border)", padding: phone ? "14px 18px" : "16px 24px" }}>
        {/* The phone draws a line above the button, into the sheet's spare room, so the button never moves. */}
        <div className="flex flex-col-reverse gap-[10px] md:flex-row md:items-center md:gap-[14px]">
          <PrimaryButton
            type="button"
            data-testid={phone ? "collection-export-download-phone" : "collection-export-download"}
            {...waiting(busy)}
            onClick={() => void press()}
            className={`${BUSY_HOST} flex-none whitespace-nowrap text-[14px] ${phone ? "w-full px-[16px] py-[12px]" : "px-[18px] py-[11px]"}`}
          >
            {x.download}
            <BusyEdge busy={busy} />
          </PrimaryButton>
          {state.at === "busy" && state.slow ? (
            <p role="status" className={status}>
              {x.slow}
            </p>
          ) : null}
          {state.at === "saved" ? (
            <div className="flex flex-col gap-[4px]">
              <p role="status" className={status}>
                {x.saved(state.saved.file)}
              </p>
              {state.saved.skippedTokens > 0 ? (
                <p role="status" className={status}>
                  {x.skippedTokens(state.saved.skippedTokens)}
                </p>
              ) : null}
            </div>
          ) : null}
          {state.at === "refused" ? (
            <MutationError message={x.refused} />
          ) : null}
        </div>
      </div>
    </>
  );

  return (
    <>
      <div className="fixed inset-0 z-40 bg-[color-mix(in_oklab,var(--bg)_60%,transparent)] md:bg-[color-mix(in_oklab,var(--bg)_68%,transparent)]" onClick={close} aria-hidden {...inertExemptProps} />
      <div ref={host} role="dialog" aria-modal="true" aria-label={x.title} data-testid="collection-export-dialog" className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
        <div ref={wideRef} className="pointer-events-auto hidden min-h-[min(var(--sheet-min,0px),85dvh,760px)] md:flex md:flex-col" style={{ width: 560, maxHeight: "min(85dvh, 760px)", background: "var(--surface-rail)", border: "1px solid var(--border-strong)", borderRadius: 16, boxShadow: "var(--modal-shadow)", overflow: "hidden" }}>
          {body(false)}
        </div>
        <div ref={phoneRef} data-sheet-panel="" className="anim-sheet-in-phone pointer-events-auto absolute bottom-0 left-0 right-0 flex max-h-[calc(100dvh-52px)] min-h-[min(var(--sheet-min,0px),calc(100dvh-52px))] flex-col md:hidden" style={{ background: "var(--surface-rail)", borderTop: "1px solid var(--border-strong)", borderRadius: "22px 22px 0 0", boxShadow: "0 -20px 50px rgba(0,0,0,0.5)", ...drag.style }}>
          <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab" />
          {body(true)}
        </div>
      </div>
    </>
  );
}
