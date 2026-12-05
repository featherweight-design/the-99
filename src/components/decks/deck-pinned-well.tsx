"use client";
// R4 D1: the deck's All · Shopping · Stats · Notes switch, drawn once in the tab bar on the deck tab (it replaced the
// toolbar's own copy and the pinned mirror of it). Its presses drive the filter and the deck panel's Stats and Notes;
// the tabs name the page's `DeckBarPanel`s through `DECK_BAR_IDS`.

import { SegmentedSwitch } from "../ui/segmented-switch";
import { deckStatsCopy } from "@/lib/copy/deck-stats";
import { deckNotesCopy } from "../../lib/copy/deck-notes";
import { DECK_BAR_IDS } from "./group-toggle";

export type PinnedWellValue = "all" | "shopping" | "stats" | "notes";

/** The attribute the deck tab bar carries. */
export const DECK_TABS_BAR_ATTR = "data-deck-tabs-bar";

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
      onChange={onChange}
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
