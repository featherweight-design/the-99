"use client";
// ExportDialog — §Export Dialog / Sheet: modal (desktop) / bottom sheet (mobile), the decklist, to copy or download.
// Task 10. Reuses useDialogA11y for focus trap, Escape, focus-return.

import { useCallback, useRef, useState, type RefObject } from "react";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { inertExemptProps, useInertWhileOpen } from "../../lib/a11y/inert-page";
import { downloadTextFile } from "../../lib/decks/download";
import {
  bodyLine,
  buildDecklistText,
  decklistGroups,
  commanderLines,
  decklistFilename,
  type DecklistCard,
} from "../../lib/decks/export-helpers";
import { ExportCopyButton } from "./export-copy-button";
import { GhostButton } from "@/components/ui/button";
import { TOUCH_HIT } from "../ui/touch-hit";
import {
  exportDialogCopy,
  overCopy,
} from "../../lib/copy/decks-builder";
import { deckBodySize } from "../../lib/decks/deck-size";
import { FLOOR_DESKTOP } from "../ui/held-height";
import { SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";
import { captureEngagement } from "../../lib/analytics/posthog";

interface ExportDialogProps {
  deckName: string;
  commanderName: string;
  /** The second commander, or null for the single-commander deck most decks are. */
  partnerName: string | null;
  /** The printing each commander's line names (deck printings): the one the deck shows, absent
      for a commander the player does not own. */
  commanderPrinting?: { setCode?: string; collectorNumber?: string } | null;
  partnerPrinting?: { setCode?: string; collectorNumber?: string } | null;
  /** Body cards (both commanders excluded), each already named by the printing
      the player owns — see `printedNameOf` at the call site. */
  decklistCards: DecklistCard[];
  open: boolean;
  onClose: () => void;
  /**
   * Draw the dialog as a STATIC SPECIMEN rather than opening it — no scroll
   * lock, no focus trap, no Escape handler. `/about` is the only caller: it
   * draws this dialog as a figure, and an open dialog rendered into a
   * reference page would lock that page's own scroll and swallow the reader's
   * Tab. See `useDialogA11y`'s `inert`.
   */
  inert?: boolean;
  /** Where focus goes on close, when the opener knows better than the focus at mount (`useDialogA11y`). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function ExportDialog({
  deckName,
  commanderName,
  partnerName,
  commanderPrinting = null,
  partnerPrinting = null,
  decklistCards,
  open,
  onClose,
  inert = false,
  returnFocusRef,
}: ExportDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState("");

  // Focus trap, Escape, focus-return, body scroll lock — all hooks must run
  // before any early return, so the lock tracks `open` rather than the mount.
  useDialogA11y(dialogRef, onClose, { lockScroll: open, inert, returnFocusRef });
  const drag = useSheetDrag(open && !inert, onClose);
  // The dialog wrapper is the host; the scrim beside it stays live (exempt) so a press on it still dismisses.
  const inertRef = useInertWhileOpen(open && !inert);
  const dialogHost = useCallback((el: HTMLDivElement | null) => { dialogRef.current = el; inertRef(el); }, [inertRef]);

  if (!open) return null;

  const decklistText = buildDecklistText({
    commanderName, partnerName, commanderPrinting, partnerPrinting, cards: decklistCards,
  });

  // The preview draws the commanders accented above a separator and the body
  // beneath, so it composes its own lines rather than splitting the export text
  // — that text now carries section headers, which the preview never showed.
  // Its muted `// name — count` header and separator are presentational only.
  const commanderPreviewLines = commanderLines({ commanderName, partnerName, commanderPrinting, partnerPrinting });
  // Composed through the same helper the exported text uses, so the preview
  // cannot show a line shape the copied file does not have.
  // In the copied text's order, its type groups' (the headers themselves are the text's, not drawn).
  const bodyLines = decklistGroups(decklistCards).flatMap(([, cards]) => cards.map(bodyLine));
  // The body count, which is what `built` means everywhere else — derived here
  // rather than passed in, so it cannot disagree with the preview's own header.
  const built = decklistCards.reduce((sum, c) => sum + c.quantity, 0);
  const totalCards = commanderPreviewLines.length + built;
  // A hundred cards including the commanders, so a pair's body is 98 and the
  // overage line measures against that rather than a written-down 99.
  const bodySize = deckBodySize(partnerName !== null);

  return (
    <>
      {/* Overlay dim — 0.60 mobile / 0.68 desktop */}
      <div
        className="fixed inset-0 z-40 bg-[color-mix(in_oklab,var(--bg)_60%,transparent)] md:bg-[color-mix(in_oklab,var(--bg)_68%,transparent)]"
        onClick={onClose}
        aria-hidden
        {...inertExemptProps}
      />
      {/* Single aria-live status region — hoisted here so it renders exactly once regardless of layout path */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {status}
      </div>
      {/* Positioning wrapper — pointer-events pass through to the overlay so
          clicking outside either layout still dismisses. */}
      <div
        ref={dialogHost}
        role="dialog"
        aria-modal="true"
        aria-label={exportDialogCopy.title}
        className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
      >
        {/* Desktop modal — centered in the viewport by the flex wrapper */}
        <div
          className={`hidden md:flex md:flex-col pointer-events-auto ${FLOOR_DESKTOP}`}
          style={{
            width: 560,
            // The drawing sized the modal to a short list. A 99-card decklist would
            // otherwise grow it past both edges of the viewport, since the centring wrapper does not clip its child.
            maxHeight: "min(85dvh, 760px)",
            background: "var(--surface-rail)",
            border: "1px solid var(--border-strong)",
            borderRadius: 16,
            boxShadow: "var(--modal-shadow)",
            overflow: "hidden",
          }}
        >
          <DialogContent
            deckName={deckName}
            activeText={decklistText}
            commanderLines={commanderPreviewLines}
            bodyLines={bodyLines}
            totalCards={totalCards}
            built={built}
            bodySize={bodySize}
            setStatus={setStatus}
            onClose={onClose}
            isMobile={false}
          />
        </div>

        {/* Mobile bottom sheet */}
        <div
          data-sheet-panel=""
          className="flex flex-col md:hidden absolute left-0 right-0 bottom-0 pointer-events-auto anim-sheet-in-phone"
          style={{
            background: "var(--surface-rail)",
            borderTop: "1px solid var(--border-strong)",
            borderRadius: "22px 22px 0 0",
            boxShadow: "0 -20px 50px rgba(0,0,0,0.5)",
            height: 590,
            ...drag.style,
          }}
        >
          <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab" />
          <DialogContent
            deckName={deckName}
            activeText={decklistText}
            commanderLines={commanderPreviewLines}
            bodyLines={bodyLines}
            totalCards={totalCards}
            built={built}
            bodySize={bodySize}
            setStatus={setStatus}
            onClose={onClose}
            isMobile={true}
          />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Inner content — shared between mobile and desktop layouts
// ---------------------------------------------------------------------------

interface DialogContentProps {
  deckName: string;
  activeText: string;
  commanderLines: string[];
  bodyLines: string[];
  totalCards: number;
  /** Matched body cards — over the body size adds one line, see
      overCopy.exportNote. */
  built: number;
  /** 99, or 98 for a pair. */
  bodySize: number;
  setStatus: (s: string) => void;
  onClose: () => void;
  isMobile: boolean;
}

function DialogContent({
  deckName,
  activeText,
  commanderLines,
  bodyLines,
  totalCards,
  built,
  bodySize,
  setStatus,
  onClose,
  isMobile,
}: DialogContentProps) {
  return (
    <>
      {/* Header: border-bottom mobile only */}
      <div
        className="flex flex-none items-center justify-between"
        style={{
          padding: isMobile ? "8px 18px 14px" : "20px 24px 16px",
          borderBottom: isMobile ? "1px solid var(--border)" : undefined,
        }}
      >
        <div>
          <p
            className="font-display font-bold m-0"
            style={{
              fontSize: isMobile ? 19 : 22,
              color: "var(--fg)",
            }}
          >
            {exportDialogCopy.title}
          </p>
          {/* Desktop-only subtitle */}
          {!isMobile && (
            <p
              className="font-mono m-0"
              style={{ fontSize: 11, color: "var(--fg-faint)", marginTop: 3 }}
            >
              {exportDialogCopy.sub}
            </p>
          )}
        </div>
        {/* Dismiss button */}
        {isMobile ? (
          <button
            type="button"
            onClick={onClose}
            className={`${TOUCH_HIT} bg-transparent border-none text-[color:var(--fg-faint)]`}
            style={{ fontSize: 17 }}
            aria-label={exportDialogCopy.closeAria}
          >
            ✕
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="-mr-[8px] flex h-[36px] w-[36px] cursor-pointer items-center justify-center border-none bg-transparent text-[15px] text-[color:var(--fg-muted)]"
            aria-label={exportDialogCopy.closeAria}
          >
            ✕
          </button>
        )}
      </div>

      {/* Body. min-h-0 is load-bearing: a flex item's default min-height is its
          content, so without it the body refuses to shrink and the modal's
          max-height has nothing to give. */}
      {/* `overscroll-contain` (Hugh, 2026-10-03): stops a scroll of this body at either
          end from chaining into the page behind the dialog. */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
      >
        {/* Decklist body */}
          <div style={{ margin: isMobile ? "14px 18px" : "0 24px" }}>
            {/* Over the body size: one line stating the arithmetic in the one
                place the list leaves the app. Not a warning and not a blocker —
                export stays enabled, because the player is very likely pasting
                this somewhere to do the cutting. */}
            {built > bodySize && (
              <p
                style={{
                  fontSize: isMobile ? 12 : 12.5,
                  lineHeight: 1.5,
                  color: "var(--warning)",
                  margin: "0 0 10px",
                }}
              >
                {/* The size figure is the whole list, commanders included, so it
                    agrees with the preview header a few lines down rather than
                    contradicting it. The overage is still measured off the body:
                    a Commander deck holds a hundred cards, so 105 really is five
                    over whether one card of it leads the deck or two do. */}
                {overCopy.exportNote(String(totalCards), String(built - bodySize))}
              </p>
            )}
            <pre
              className="font-mono"
              style={{
                fontSize: isMobile ? 11.5 : 12.5,
                lineHeight: isMobile ? 1.85 : 1.8,
                color: "var(--fg-body)",
                background: "var(--bg)",
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: isMobile ? "14px 16px" : "16px 18px",
                // No fixed height. The drawing's 250px clipped a real decklist.
                // Sizing to content puts the scroll on the body.
                overflow: "hidden",
                margin: 0,
                whiteSpace: "pre-wrap",
              }}
            >
              {/* Preview-only comment header — not part of the copied text */}
              <span aria-hidden style={{ color: "var(--fg-faint)" }}>
                {exportDialogCopy.previewHeader(deckName, totalCards)}
                {"\n"}
              </span>
              {/* Commander lines: one per commander, both for a pair */}
              {commanderLines.map((line) => (
                <span key={line} style={{ color: "var(--accent-text)" }}>
                  {line}
                  {"\n"}
                </span>
              ))}
              {/* Preview-only separator — not part of the copied text */}
              <span aria-hidden style={{ color: "var(--border-strong)" }}>
                {isMobile ? "—" : "————————————"}
                {"\n"}
              </span>
              {/* Body lines. 8.10: one column at both widths, so the list reads top to bottom as it pastes. */}
              <span>
                {bodyLines.map((line, i) => (
                  <span key={line} style={{ color: "var(--fg-body)" }}>
                    {line}
                    {i < bodyLines.length - 1 ? "\n" : ""}
                  </span>
                ))}
              </span>
            </pre>
          </div>
      </div>

      {/* Footer — one hairline serves both rows; the link row adds no second
          divider of its own. */}
      <div className="flex-none" style={{ borderTop: "1px solid var(--border)" }}>
      <div
        className="flex items-center gap-[8px]"
        style={{ padding: isMobile ? "14px 18px" : "16px 24px" }}
      >
        {/* Copy to clipboard — primary */}
        <ExportCopyButton
          text={activeText}
          onStatus={setStatus}
        />

        {/* Download .txt — secondary (both breakpoints) */}
        <GhostButton
          onClick={() => {
            downloadTextFile(decklistFilename(deckName), activeText);
            captureEngagement("feature_used", { feature: "deck_export" });
          }}
          className={`text-[14px] ${isMobile ? "px-[16px] py-[12px]" : "px-[18px] py-[11px]"}`}
        >
          {/* Mobile label: ".txt", desktop: "Download .txt" */}
          <span className="md:hidden">{exportDialogCopy.downloadShort}</span>
          <span className="hidden md:inline">{exportDialogCopy.download}</span>
        </GhostButton>

      </div>

      </div>
    </>
  );
}
