"use client";
// The Cards toolbar's File menu (collection export handoff R5, X2; a labeled chip since update home R2, M4): phones only (below md), the last control of the Cards toolbar, at the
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
import { ReplaceIcon } from "./replace-icon";
import { ExportIcon } from "./export-icon";
import { Chevron } from "../ui/chevron";
import { TargetBox } from "../discovery/targets-provider";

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
        // Update home R2 (M4): a labeled chip in place of the bare ⋯, drawn as Sort's compact trigger beside it
        // (FilterPanel chip look: 44px, rounded-full, 12.5px medium, --elevated, accent edge while open), so it reads as
        // the row's other dropdown. "File": both rows are about the collection's file, one in and one out.
        className={`relative inline-flex min-h-[44px] flex-none cursor-pointer items-center gap-[8px] whitespace-nowrap rounded-full border border-solid px-[13px] py-[8px] font-sans text-[12.5px] font-medium text-[color:var(--fg)] transition-colors ${
          open ? "border-[color:var(--accent)] bg-[color:var(--border-strong)]" : "border-[color:var(--border-strong)] bg-[color:var(--elevated)]"
        }`}
      >
        <span>{x.menuLabel}</span>
        <Chevron open={open} />
        <TargetBox id="tour:collection-update" />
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
              {/* The Add cards sheet's row mark (16px, --accent-text), so the two rows read as in and out (M2). */}
              <span className="flex flex-none text-[color:var(--accent-text)]"><ReplaceIcon size={16} className="block" /></span>
              <span className="truncate">{x.update}</span>
            </Link>
            <button type="button" onClick={openExport} aria-haspopup="dialog" data-testid="collection-export-phone" className={row} {...sheetRow}>
              <span className="flex flex-none text-[color:var(--accent-text)]"><ExportIcon size={16} className="block" /></span>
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
