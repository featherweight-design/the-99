// Decklist group header — label + count, with an optional desktop right note.
// Server-pure (no "use client" directive).
// §Decklist Group, §`Couldn't identify` group header (design table).

// src/lib/copy/recommendations is imported here so the auto-count clause
// ("9 · 9 auto") comes from the copy module rather than a bare inline string.
import type { ReactNode } from "react";
import { recommendationsCopy } from "../../lib/copy/recommendations";
import { Chevron } from "../ui/chevron";

interface DecklistGroupHeaderProps {
  label: string;
  /** Null draws no count at all: a group whose read failed has no honest figure to give. */
  count: number | null;
  /** The unresolved group draws its count in --warning; every other group is faint. */
  countColor?: string;
  /** Right-aligned on desktop only (e.g. "37 recommended"). */
  note?: ReactNode;
  /** The draft note is brass; every other note is the quiet default. */
  noteColor?: string;
  /**
   * Draw the note on a phone too (small items 2, `Draft-Note-Phone`'s 390 frame): on the heading's line
   * right after the count, 8px from it, at the same mono 10.5px; from `md` it moves to the right edge as
   * before. Only the draft's `n changed, not yet committed` note asks for it: every other note (a precon's
   * commander, the unresolved group, tokens) stays desktop only, as shipped.
   */
  noteEveryWidth?: boolean;
  /** Promotes the label to an h3 so a group can be a labelled landmark. */
  headingId?: string;
  /** The promoted heading's level: 3 under a deck list, 2 where the head is a page's own section (the public pages). */
  headingLevel?: 2 | 3;
  /** Gives the heading a −1 tabindex so a write can hand focus to it. The review
   *  page lands here after a restore: the group the row left names where the
   *  reader is, which a bare wrapper div would not. Off everywhere else — a
   *  heading nothing focuses does not need to be focusable. */
  focusable?: boolean;
  /**
   * Shopping groups: the arithmetic this group closes, shown beside the label in
   * mono 10px --fg-faint. E.g. "1 · closes 2→10". Omit in normal groups.
   * Brief: mono 10px --accent label, mono 10px --fg-faint gap clause beside it.
   */
  gapClause?: string;
  /**
   * How many cards in this group carry the `auto` flag. When > 0, the count
   * span reads "{count} · {autoCount} auto" using recommendationsCopy.auto.groupCount.
   * Zero means no auto clause — "9 · 0 auto" would be noise for groups where
   * the player has already kept or removed everything.
   */
  autoCount?: number;
  /**
   * A group the reader can fold: the heading becomes the control (`aria-expanded`, naming the panel it
   * hides), with the app's chevron after it, as the Stats cards draw theirs. 44px tall on a phone. Omit
   * for a group that never folds, which is every other.
   */
  toggle?: { open: boolean; onToggle: () => void; panelId: string };
  /**
   * The deck refresh's bare head (R3-YourDeck, the All and Shopping lists): a diamond, the display face and the
   * mono count, 18px above and 10px below, with no hairline under it. A Shopping group keeps its gap clause where
   * the count sits (it carries the count itself). Off for the pass sheet and the review page, which keep the
   * shipped head.
   */
  diamond?: boolean;
  /** A ⋮ at the head's end, every width (a tag group's Rename / Delete tag). */
  menu?: ReactNode;
  /** Right beside the heading, outside it (the AI icon). */
  after?: ReactNode;
}

export function DecklistGroupHeader({
  label,
  count,
  countColor = "var(--fg-faint)",
  note,
  noteColor = "var(--fg-locked)",
  noteEveryWidth = false,
  headingId,
  headingLevel = 3,
  focusable = false,
  gapClause,
  autoCount = 0,
  toggle,
  diamond = false,
  menu,
  after,
}: DecklistGroupHeaderProps) {
  // The mobile gap was absent, not zero by intent: "Lands 1" rendered as
  // "Lands1". 6px matches the tab's own label/count pairing.
  // Shopping groups use mono 10px --accent-text for the label; normal groups use the
  // standard sans/display weight.
  const labelClass = diamond
    ? "font-display font-semibold text-[15px] md:text-[16px] leading-[1.2] m-0"
    : gapClause
    ? "font-mono text-[10px] m-0 uppercase tracking-[.14em]"
    : "font-sans md:font-display font-semibold text-[12.5px] md:text-[15px] m-0";
  const labelColor = gapClause && !diamond ? "var(--accent-text)" : "var(--fg)";

  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div
      className={`flex ${diamond ? "items-center pt-[18px] pb-[10px]" : "items-baseline mb-[6px] md:mb-[8px] md:pb-[7px] md:border-b md:border-b-[color:var(--border)] md:border-[color:var(--border)]"} ${note && noteEveryWidth ? "justify-start md:justify-between" : "justify-between"}`}
    >
      <div className={`flex ${diamond ? "items-center gap-[9px]" : "items-baseline gap-[6px] md:gap-[10px]"}`}>
        {diamond ? <span aria-hidden className="text-[8px] leading-none text-[color:var(--accent-text)]">◆</span> : null}
        {headingId ? (
          // Labelled rather than left to its text content, so the count is part
          // of the one announcement — "Couldn't identify · 2" — instead of
          // arriving as a bare number from the sibling span.
          <Heading
            id={headingId}
            tabIndex={focusable ? -1 : undefined}
            aria-label={count === null ? label : `${label} · ${count}`}
            className={labelClass}
            style={{ color: labelColor }}
          >
            {toggle ? (
              <button
                type="button"
                aria-expanded={toggle.open}
                aria-controls={toggle.open ? toggle.panelId : undefined}
                aria-label={count === null ? label : `${label} · ${count}`}
                onClick={toggle.onToggle}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-[8px] border-0 bg-transparent p-0 text-left text-inherit [font:inherit] md:min-h-0"
              >
                {label}
                <Chevron kind="disclosure" open={toggle.open} className="text-[color:var(--fg-muted)]" />
              </button>
            ) : label}
          </Heading>
        ) : (
          <span className={labelClass} style={{ color: labelColor }}>
            {label}
          </span>
        )}

        {/* Shopping: gap clause (e.g. "1 · closes 2→10") in --fg-faint beside label. */}
        {gapClause ? (
          <span
            className={diamond ? "font-mono text-[10.5px] md:text-[11px]" : "font-mono text-[10px]"}
            style={{ color: diamond ? "var(--accent-text)" : "var(--fg-faint)" }}
          >
            {gapClause}
          </span>
        ) : count === null ? null : (
          <span
            className="font-mono text-[10px] md:text-[11px]"
            style={{ color: diamond ? "var(--accent-text)" : countColor }}
            aria-hidden={headingId ? true : undefined}
          >
            {autoCount > 0
              ? `${count} · ${recommendationsCopy.auto.groupCount(String(autoCount))}`
              : count}
          </span>
        )}
        {after}
      </div>

      {note && (
        <span
          className={noteEveryWidth ? "ml-[8px] font-mono text-[10.5px] md:ml-auto" : "hidden md:block font-mono text-[10.5px]"}
          style={noteEveryWidth ? { color: noteColor } : { color: noteColor, marginLeft: "auto" }}
        >
          {note}
        </span>
      )}
      {menu ? <span className={`${note ? "ml-[10px]" : "ml-auto"} flex flex-none items-center`}>{menu}</span> : null}
    </div>
  );
}
