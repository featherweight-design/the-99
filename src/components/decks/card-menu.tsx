"use client";

// A card's ⋮ menu (Move to Maybeboard R2): the deck tile ⋯ menu's panel and sheet, for one card. On a deck list row
// and a deck card tile it holds Send to Maybeboard and Remove from deck; on a Maybeboard row and tile, Add to deck and
// Remove from Maybeboard. On a row it sits beside the ✕; on a tile it takes the ✕'s caption column (the ✕ is its last row). Desktop: the anchored panel (`ANCHORED_PANEL_CLASS`, the deck menu's 38px `ITEM` rows).
// Below 768px: `DeckMenuSheet`, headed by the card's name and type line in the deck's name and commander slots.

import { useEffect, useId, useState } from "react";
import { ANCHORED_PANEL_CLASS, useAnchoredPanel } from "../ui/anchored-panel";
import { useIsDesktop } from "../ui/use-is-desktop";
import { TOUCH_HIT } from "../ui/touch-hit";
import { ITEM } from "./deck-card-overflow";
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

export function CardMenu({ name, typeLine, items, place, className = "" }: { name: string; typeLine: string | null; items: CardMenuItem[]; place: "row" | "caption"; /** The row's column order, so the ⋮ sits beside the ✕. */ className?: string }) {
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
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open, isDesktop, panelRef, triggerRef]);
  const pick = (item: CardMenuItem) => { setOpen(false); item.onPress(); };
  const rows = (sheet: boolean) =>
    items.map((item) => (
      <button
        key={item.key}
        type="button"
        data-card-menu-row={item.key}
        onClick={() => pick(item)}
        className={`${sheet ? `${SHEET_ROW} cursor-pointer bg-transparent` : `${ITEM} first:border-t-0 cursor-pointer bg-transparent`} ${item.danger ? "text-[color:var(--danger)]" : "text-[color:var(--fg)]"}`}
      >
        <span className="truncate">{item.label}</span>
      </button>
    ));

  return (
    <div className={`relative flex flex-none self-stretch ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        data-card-menu
        onClick={() => setOpen((o) => !o)}
        aria-label={cardMenuCopy.trigger(name)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        // A row: a 26px column beside the ✕, in its ink. A tile's caption: the ✕'s own column (44px phone, 32px desktop).
        className={`flex flex-none cursor-pointer items-center justify-center self-stretch rounded-[6px] border-none bg-transparent p-0 ${
          place === "caption" ? "w-[44px] md:w-[32px]" : `w-[26px] ${TOUCH_HIT}`}
          text-[color:var(--border-dashed)] group-hover:text-[color:var(--fg-body)] ${open ? "bg-[color:var(--elevated)] text-[color:var(--fg)]" : ""}`}
      >
        <Dots />
      </button>
      {open && isDesktop && (
        <div
          id={panelId}
          ref={panelRef}
          style={{ width: WIDTH, ...(at ? { position: "fixed", top: at.top, left: at.left, marginTop: 0, maxHeight: at.maxHeight } : {}) }}
          className={`absolute right-0 top-full mt-[6px] sm:mt-[4px] flex flex-col ${ANCHORED_PANEL_CLASS}`}
        >
          <div className="min-h-0 overflow-y-auto">{rows(false)}</div>
        </div>
      )}
      {open && !isDesktop && (
        <DeckMenuSheet panelId={panelId} headId={headId} deckName={name} commanderName={typeLine} step={null} busy={false}
          onClose={() => setOpen(false)} onBackStep={() => false} returnFocusRef={triggerRef} mode="menu">
          {rows(true)}
        </DeckMenuSheet>
      )}
    </div>
  );
}
