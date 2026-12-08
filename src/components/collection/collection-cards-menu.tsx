"use client";
// The Cards toolbar's ⋯ (collection export handoff R5, X2): phones only (below md), the last control of the Cards toolbar, at the
// right end of row B (Filters · Sort · count · ⋯). From md the head draws Update · Export · Add cards instead, so this is not drawn there.
// The deck ⋯'s phone sheet (`DeckMenuSheet`, `SHEET_ROW`).
//
// Two rows, both about the collection as a whole: Update collection (the upload's door, the same href as the head's button and the
// Add cards sheet's row) and Export collection, which closes the sheet and opens the Export collection dialog. Drawn only where
// Cards draws (a collection with anything in it); the empty page has no toolbar, so it has no ⋯ (X7).

import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { COVERED_WITH_MAIN } from "../shell/covered-layer";
import { collectionExportCopy as x } from "../../lib/copy/collection-export";
import { leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { DeckMenuSheet, SHEET_ROW } from "../decks/deck-menu-sheet";
import { CollectionExportDialog, type ExportCounts } from "./collection-export-dialog";

export function CollectionCardsMenu({ counts, filtered }: { counts: ExportCounts; filtered: boolean }) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headId = useId();

  function openExport() {
    setOpen(false);
    setExporting(true);
  }

  const row = `${SHEET_ROW} cursor-pointer bg-transparent text-[color:var(--fg)] no-underline`;
  const sheetRow = { "data-sheet-row": "" };

  return (
    <div className="relative flex-none md:hidden" data-collection-cards-menu>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={x.menuAria}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-testid="collection-cards-menu"
        // The deck header's ⋯ plate at 44px, row B's height.
        className={`flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[10px] border border-solid border-[color:var(--border-strong)] p-0 font-mono text-[13px] tracking-[1px] transition-colors ${
          open ? "bg-[color:var(--elevated)] text-[color:var(--fg)]" : "bg-transparent text-[color:var(--fg-body)] hover:bg-[color:var(--elevated)]"
        }`}
      >
        …
      </button>
      {open ? (
        <DeckMenuSheet
          panelId={panelId}
          headId={headId}
          deckName={x.menuHead}
          commanderName={x.menuSub(counts.cards, counts.tokens)}
          step={null}
          busy={false}
          onClose={() => setOpen(false)}
          onBackStep={() => false}
          returnFocusRef={triggerRef}
          mode="menu"
        >
          <div data-menu-group>
            <Link href="/collection/replace" className={row} {...sheetRow} onClickCapture={() => leaveDialogsForNavigation()}>
              <span className="truncate">{x.update}</span>
            </Link>
            <button type="button" onClick={openExport} aria-haspopup="dialog" data-testid="collection-export-phone" className={row} {...sheetRow}>
              <span className="truncate">{x.row}</span>
            </button>
          </div>
        </DeckMenuSheet>
      ) : null}
      {/* On the body, as the deck ⋯ portals its Export dialog: the toolbar is a sticky z-2 layer, and a dialog inside it sits
          under the tab bar (z-40). Outside <main>, so it goes inert with it under a navigation's screen. */}
      {exporting
        ? createPortal(
            <div {...{ [COVERED_WITH_MAIN]: "" }}>
              <CollectionExportDialog counts={counts} filtered={filtered} returnFocusRef={triggerRef} onClose={() => setExporting(false)} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
