"use client";
// 8.1 (walkthrough follow-ups): the deck toolbar's All · Shopping · Stats · Notes well, mirrored into the pinned tab bar
// once the toolbar's own copy has scrolled under it. The same SegmentedSwitch, the same labels and counts; its presses
// drive the same state the toolbar does (the filter, and the deck panel's Stats and Notes), so the two never disagree.

import { useEffect, useState } from "react";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { deckStatsCopy } from "@/lib/copy/deck-stats";
import { deckNotesCopy } from "../../lib/copy/deck-notes";

export type PinnedWellValue = "all" | "shopping" | "stats" | "notes";

/** The attribute the pinned tab bar carries, which the toolbar's scroll test measures against. */
export const DECK_TABS_BAR_ATTR = "data-deck-tabs-bar";

/**
 * True once the in-page toolbar well (`[data-toolbar-group]`) has scrolled up under the pinned bar. Read per frame from the
 * well's own rect (no observer is held on it), on scroll, on resize and when `active` flips, which is when the deck panel
 * and its well mount or leave.
 */
export function useToolbarScrolledUnderBar(active: boolean): boolean {
  const [under, setUnder] = useState(false);
  useEffect(() => {
    if (!active) return;
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const well = document.querySelector("[data-toolbar-group]");
      const bar = document.querySelector(`[${DECK_TABS_BAR_ATTR}]`);
      if (!well || !bar) {
        setUnder(false);
        return;
      }
      // The tab row's bottom edge, not the bar's: the mirror makes the bar taller, and measuring it would flip the test
      // back the moment it drew. The top of the viewport while the bar has slid away.
      const row = bar.querySelector('[role="tablist"]') ?? bar;
      const barBottom = Math.max(0, row.getBoundingClientRect().bottom);
      const wellRect = well.getBoundingClientRect();
      // A well with no box (not laid out, or hidden) is not scrolled under anything.
      setUnder(wellRect.height > 0 && wellRect.bottom <= barBottom);
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [active]);
  // Inactive reads false without a state write: a tab switch needs no reset pass.
  return active && under;
}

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
