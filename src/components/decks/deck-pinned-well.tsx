"use client";
// R4 D1: the deck's All · Shopping · Stats · Notes switch, drawn once in the tab bar on the deck tab (it replaced the
// toolbar's own copy and the pinned mirror of it). Its presses drive the filter and the deck panel's Stats and Notes;
// the tabs name the page's `DeckBarPanel`s through `DECK_BAR_IDS`.

import { SegmentedSwitch } from "../ui/segmented-switch";
import { deckStatsCopy } from "@/lib/copy/deck-stats";
import { deckNotesCopy } from "../../lib/copy/deck-notes";
import { DECK_BAR_IDS } from "./group-toggle";
import { landOnTabSwitch } from "./reveal-tab";

/** The deck tab's panel, whose top a switch lands on. */
const DECK_TAB_PANEL_ID = "panel-deck";

export type PinnedWellValue = "all" | "shopping" | "stats" | "notes";

export { DECK_TABS_BAR_ATTR } from "./reveal-tab";

export function PinnedDeckWell({
  value,
  allCount,
  shoppingCount,
  notesCount,
  onChange,
}: {
  value: PinnedWellValue;
  allCount: number;
  shoppingCount: number;
  /** Open notes, as the toolbar's own Notes segment counts them. */
  notesCount: number;
  onChange: (value: PinnedWellValue) => void;
}) {
  return (
    <SegmentedSwitch
      kind="tabs"
      ariaLabel={deckStatsCopy.segment.groupAria}
      tone="accent"
      fill
      ids={DECK_BAR_IDS}
      data={{ "data-pinned-toolbar-group": "" }}
      value={value}
      onChange={(next) => {
        onChange(next);
        // A switch made from deep in the list opens the new body at its top, as a tab row press does (Hugh, 2026-12-20):
        // the bar is pinned, so without this Shopping, Stats or Notes opened at the old list's scroll. The switch calls
        // this only for a segment other than the chosen one.
        landOnTabSwitch(DECK_TAB_PANEL_ID);
      }}
      segments={[
        { value: "all", label: deckStatsCopy.segment.all, count: <span className="font-mono text-[11.5px]">{allCount}</span> },
        {
          value: "shopping",
          label: deckStatsCopy.segment.shopping,
          count: <span className="font-mono text-[11.5px]">{shoppingCount}</span>,
          ink: "var(--warning)",
          data: { "data-shopping-filter": "" },
        },
        { value: "stats", label: deckStatsCopy.segment.stats, ariaLabel: deckStatsCopy.segment.aria, divideBefore: true },
        {
          value: "notes",
          label: deckNotesCopy.head.segment,
          ariaLabel: notesCount > 0 ? deckNotesCopy.head.segmentAria(String(notesCount)) : deckNotesCopy.head.segmentAriaNone,
          count: notesCount > 0 ? <span className="font-mono text-[11.5px] text-[color:var(--fg-faint)]">{notesCount}</span> : undefined,
        },
      ]}
    />
  );
}
