"use client";

// THE segmented switch: one bordered well of two or more segments, exactly one chosen. The deck toolbar's
// `All · Shopping · Stats · Notes` bar is the origin (handoff 2a); every one-of-N view or setting switch is meant
// to converge here rather than carry its own copy of the markup (segmented-switch plan, d9's rulings 2026-10-15).
//
// The role follows what the switch does. One that swaps a visible panel or view is a `tablist`; one that changes
// a setting, an order or a grouping is a `radiogroup`. Either way the well is one tab stop (roving `tabIndex`)
// and the arrow, Home and End keys move the choice and the focus together (`onSegmentKeys`).
//
// Two tones. `accent` lets a segment carry its own ink, selected or not (the bar's warm Shopping); `neutral`
// draws every segment alike, muted at rest and `--fg` on the accent wash and ring when chosen, for a quieter switch.

import { useId, type CSSProperties, type ReactNode } from "react";
import { BUSY_HOST, BusyEdge } from "./pending-mark";
import { onSegmentKeys } from "./segment-keys";
import { TOUCH_HIT } from "./touch-hit";

export type Segment<T extends string> = {
  value: T;
  label: ReactNode;
  /** The accessible name when the drawn label is not the whole of it. */
  ariaLabel?: string;
  /** Drawn after the label (the bar's counts), styled by the caller. */
  count?: ReactNode;
  /** The segment's own ink under the `accent` tone, a CSS color (`var(--warning)`). Neutral ignores it. */
  ink?: string;
  /** A hairline before this segment, splitting the well into groups. */
  divideBefore?: boolean;
  /** Data attributes for the segment's button, for probes and tests. */
  data?: Record<`data-${string}`, string>;
  /** Being read: the segment says so (`aria-busy`) and draws the busy edge along its bottom. */
  busy?: boolean;
  /** Nothing to show (a filter value with no cards): native `disabled`, dimmed to the one 0.5 (pending pattern K5). */
  disabled?: boolean;
};

/** One segment's box (handoff 2a): a 44px target at phone, content height from `md:`. */
const SEGMENT_BASE =
  "flex min-h-[44px] flex-1 items-center justify-center gap-[6px] whitespace-nowrap rounded-[6px] px-[14px] py-[6px] font-sans text-[14px] transition-[filter] hover:brightness-125 md:min-h-0 md:flex-none md:text-[13.5px]";

/**
 * The compact segment (the /decks `Tiles · Stats` switch's own, handoff R2): 40px tall at phone and 30px from `md:`, in
 * a well with a 2px inset and normal weight at rest. Equal shares of the well under `fill`, content width otherwise.
 * A coarse pointer gets a 44px hit past the drawn segment (`TOUCH_HIT`), so the well keeps its height; not under
 * `scroll`, whose well clips a pseudo-element past its padding box and would scroll on it.
 */
const SEGMENT_COMPACT =
  "inline-flex h-[40px] items-center justify-center whitespace-nowrap rounded-[7px] px-[13px] text-[13px] md:h-[30px]";

const SIZES = {
  default: { well: "p-[3px]", segment: SEGMENT_BASE, fill: "", rest: "font-medium" },
  compact: { well: "flex-none p-[2px]", segment: SEGMENT_COMPACT, fill: "flex-1 max-md:px-[6px] md:flex-none", rest: "font-normal" },
} as const;

export function SegmentedSwitch<T extends string>({
  kind,
  ariaLabel,
  segments,
  value,
  onChange,
  tone = "neutral",
  fill = false,
  data,
  ids,
  size = "default",
  drawn,
  pressFill = false,
  scroll = false,
}: {
  /** `tabs` for a switch that swaps a visible panel or view; `radio` for one that changes a setting. */
  kind: "tabs" | "radio";
  ariaLabel: string;
  segments: readonly Segment<T>[];
  /** The chosen segment. Null chooses none, and the first segment then holds the tab stop. */
  value: T | null;
  onChange: (next: T) => void;
  tone?: "accent" | "neutral";
  /** Full width at phone, the segments sharing it; content width from `md:` either way. */
  fill?: boolean;
  data?: Record<`data-${string}`, string>;
  /**
   * Stable ids for each segment (tabs or radios), in place of generated ones. A tablist may also name each tab's
   * panel: the chosen tab then names it in `aria-controls`, and the caller draws that panel as `role="tabpanel"`
   * labelled by the tab's id.
   */
  ids?: { tab: (v: T) => string; panel?: (v: T) => string };
  size?: keyof typeof SIZES;
  /**
   * The segment drawn chosen when it is not yet `value`: a press waiting on its read takes the fill at once, while
   * the role's selected state and the tab stop still follow `value`.
   */
  drawn?: T;
  /** An unchosen segment takes the chosen fill under the finger (`active:`), so a press shows in the frame it lands. */
  pressFill?: boolean;
  /**
   * The well scrolls sideways, its scrollbar hidden, rather than overflowing its row: for a switch with more
   * segments than a phone's width holds. Every segment keeps its content width (`flex-none`), so `fill` is ignored.
   */
  scroll?: boolean;
}) {
  const sized = SIZES[size];
  // Under `scroll` a segment never shares or shrinks: the well scrolls instead.
  // Its focus ring is drawn INSIDE the segment: the scrolling well clips everything past its 2px padding, and the
  // base ring sits 2px outside the element, so it lost its top, bottom and the end segments' outer edges.
  const segment = scroll
    ? `${sized.segment.replace(/(^| )flex-1( |$)/, "$1$2")} flex-none focus-visible:outline-offset-[-2px]`
    : size === "compact" ? `${TOUCH_HIT} ${sized.segment}` : sized.segment;
  const share = fill && !scroll ? sized.fill : "";
  const base = useId();
  const idOf = (v: T) => (ids ? ids.tab(v) : `${base}-${v}`);
  const values = segments.map((s) => s.value);
  const stop = value !== null && values.includes(value) ? value : values[0];
  const pick = (v: T) => {
    if (v !== value) onChange(v);
  };
  return (
    <div
      role={kind === "tabs" ? "tablist" : "radiogroup"}
      aria-label={ariaLabel}
      onKeyDown={(e) => onSegmentKeys(e, values, idOf, pick, (v) => v !== value && segments.some((seg) => seg.value === v && seg.disabled === true))}
      {...data}
      className={`flex items-stretch gap-[2px] rounded-[9px] border border-solid border-[color:var(--border-strong)] ${sized.well} ${
        fill ? "w-full md:inline-flex md:w-auto" : "inline-flex w-auto"
      }${scroll ? " max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" : ""}`}
    >
      {segments.map((s) => {
        const chosen = s.value === value;
        const filled = s.value === (drawn ?? value);
        // A segment's own ink rides a custom property its class reads: Tailwind compiles only class names it can
        // read in the source, and an inline `color` would outrank every state utility.
        const own = tone === "accent" && s.ink ? s.ink : null;
        const ink = own ? "text-[color:var(--seg-ink)]" : filled ? "text-[color:var(--fg)]" : "text-[color:var(--fg-muted)]";
        const rest = pressFill ? `${sized.rest} active:bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] active:text-[color:var(--fg)]` : sized.rest;
        return [
          s.divideBefore ? (
            <span
              key={`${s.value}-divider`}
              aria-hidden
              data-switch-divider
              className="mx-[3px] my-[6px] w-px flex-none self-stretch bg-[color:var(--border-strong)]"
            />
          ) : null,
          <button
            key={s.value}
            type="button"
            id={idOf(s.value)}
            role={kind === "tabs" ? "tab" : "radio"}
            aria-selected={kind === "tabs" ? chosen : undefined}
            aria-controls={kind === "tabs" && chosen && ids?.panel ? ids.panel(s.value) : undefined}
            aria-checked={kind === "radio" ? chosen : undefined}
            aria-label={s.ariaLabel}
            aria-busy={s.busy ? true : undefined}
            disabled={s.disabled && !chosen ? true : undefined}
            tabIndex={s.value === stop ? 0 : -1}
            onClick={() => pick(s.value)}
            {...s.data}
            style={own ? ({ "--seg-ink": own } as CSSProperties) : undefined}
            className={`${BUSY_HOST} ${segment} ${share} ${ink} ${filled ? "font-semibold bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] [box-shadow:inset_0_0_0_1px_var(--accent)]" : rest} disabled:cursor-default disabled:opacity-50 disabled:hover:brightness-100`}
          >
            {s.label}
            {s.count !== undefined && s.count !== null ? <>{" "}{s.count}</> : null}
            <BusyEdge busy={!!s.busy} />
          </button>,
        ];
      })}
    </div>
  );
}
