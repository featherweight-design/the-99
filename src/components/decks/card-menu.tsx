"use client";

// A card's ⋮ menu (Maybeboard addendum-move): the deck tile ⋯ menu's panel and sheet, for one card, in the ✕'s column.
// On a deck list row and a deck card tile it holds Send to Maybeboard and Remove from deck; on a Maybeboard row and
// tile, Add to deck and Remove from Maybeboard. The ✕ is its last row, so a row has one end control.
// - Desktop: the anchored panel (`ANCHORED_PANEL_CLASS`, the deck menu's 38px `MENU_ITEM` rows), closed by a press outside
//   or Escape, which hands focus back to the ⋮.
// - Below 768px: `DeckMenuSheet`, headed by the card's name and type line in the deck's name and commander slots.
// Like the deck ⋯, no `role="menu"`: the rows are plain buttons in reading order. A row that ends the card's place in
// the list unmounts the ⋮ with it; the spent slot's Undo takes focus then (`useLandOnUndo`).

import { useEffect, useId, useState } from "react";
import { ANCHORED_PANEL_CLASS, useAnchoredPanel } from "../ui/anchored-panel";
import { useIsDesktop } from "../ui/use-is-desktop";
import { TOUCH_HIT } from "../ui/touch-hit";
import { waiting } from "../ui/pending-mark";
import { MENU_ITEM } from "../ui/menu-item";
import { DeckMenuSheet, SHEET_ROW } from "./deck-menu-sheet";
import { cardMenuCopy } from "../../lib/copy/maybe";

export type CardMenuItem = { key: string; label: string; onPress: () => void; danger?: boolean };

const WIDTH = 206;

/** The ⋮ glyph: three dots on the vertical, in the ✕'s ink. */
function Dots() {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" fill="currentColor" className="flex-none">
      <circle cx="7" cy="2.6" r="1.35" />
      <circle cx="7" cy="7" r="1.35" />
      <circle cx="7" cy="11.4" r="1.35" />
    </svg>
  );
}

export function CardMenu({
  name,
  typeLine,
  items,
  place,
  busy = false,
  className = "",
}: {
  name: string;
  typeLine: string | null;
  items: CardMenuItem[];
  /** A list row's 26px column, or a card tile caption's end column (44px phone, 32px desktop). */
  place: "row" | "caption";
  /** A press on this card is still settling (the ✕'s own `isPending`): the ⋮ keeps its look and takes no second press. */
  busy?: boolean;
  /** The row's column order, so the ⋮ sits where the ✕ did. */
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const isDesktop = useIsDesktop();
  const panelId = useId();
  const headId = useId();
  const { at, triggerRef, panelRef } = useAnchoredPanel({ open: open && isDesktop, width: WIDTH });
  useEffect(() => {
    if (!open || !isDesktop) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !triggerRef.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, isDesktop, panelRef, triggerRef]);
  const pick = (item: CardMenuItem) => {
    setOpen(false);
    if (!busy) item.onPress();
  };
  const rows = (sheet: boolean) =>
    items.map((item) => (
      <button
        key={item.key}
        type="button"
        data-card-menu-row={item.key}
        {...(sheet ? { "data-sheet-row": "" } : {})}
        onClick={() => pick(item)}
        className={`${sheet ? SHEET_ROW : `${MENU_ITEM} first:border-t-0`} cursor-pointer bg-transparent ${
          item.danger ? "text-[color:var(--danger)]" : "text-[color:var(--fg)]"}`}
      >
        <span className="truncate">{item.label}</span>
      </button>
    ));

  return (
    // A press anywhere in the menu, the portaled sheet's scrim and head included, stays here: React bubbles it through
    // the tree to the row, whose own click opens card details (the deck tile ⋯ stops it the same way).
    <div className={`relative flex flex-none self-stretch ${className}`} onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        data-card-menu=""
        onClick={busy ? undefined : () => setOpen((o) => !o)}
        {...waiting(busy)}
        aria-label={cardMenuCopy.trigger(name)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        // An icon button with no drawn box (focus rule): no ring on the hit area; the keyboard ring is the 32px square
        // centred on the glyph, below.
        className={`group/cm relative flex flex-none cursor-pointer items-center justify-center self-stretch rounded-[6px] border-none bg-transparent p-0 focus-visible:outline-none aria-disabled:cursor-default ${
          place === "caption" ? "w-[44px] md:w-[32px]" : `w-[26px] ${TOUCH_HIT}`}
          ${open ? "bg-[color:var(--elevated)] text-[color:var(--fg)]" : "text-[color:var(--border-dashed)] group-hover:text-[color:var(--fg-body)]"} transition-colors`}
      >
        <Dots />
        <span
          aria-hidden
          className={`pointer-events-none absolute left-1/2 top-1/2 h-[32px] w-[32px] -translate-x-1/2 -translate-y-1/2 rounded-[8px] group-focus-visible/cm:outline-2 group-focus-visible/cm:outline-solid group-focus-visible/cm:outline-[color:var(--accent)] ${
            // 2px off the square (focus rule F3); in a tile caption the shell clips, so the ring sits inside, as the caption ✕ does.
            place === "caption" ? "group-focus-visible/cm:-outline-offset-2" : "group-focus-visible/cm:outline-offset-2"}`}
        />
      </button>
      {open && isDesktop && (
        <div
          id={panelId}
          ref={panelRef}
          style={{ width: WIDTH, ...(at ? { position: "fixed", top: at.top, left: at.left, marginTop: 0, maxHeight: at.maxHeight } : {}) }}
          className={`absolute right-0 top-full mt-[4px] flex flex-col ${ANCHORED_PANEL_CLASS}`}
        >
          <div className="min-h-0 overflow-y-auto">{rows(false)}</div>
        </div>
      )}
      {open && !isDesktop && (
        <DeckMenuSheet
          panelId={panelId}
          headId={headId}
          deckName={name}
          commanderName={typeLine}
          step={null}
          busy={false}
          onClose={() => setOpen(false)}
          onBackStep={() => false}
          returnFocusRef={triggerRef}
          mode="menu"
        >
          {rows(true)}
        </DeckMenuSheet>
      )}
    </div>
  );
}
