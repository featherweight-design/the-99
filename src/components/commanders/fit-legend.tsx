"use client";

// The Fit Hero's legend and the key that explains it (#342, §5.1).
//
// The legend and the key are one component because the desktop trigger sits inside the legend
// row (margin-left:auto) while the panel sits below it, and both read the same open boolean.
// Two instances render at once — one per width — and each holds its own state.

import { useId, useState, type ReactNode } from "react";
import { explainedCopy } from "../../lib/copy/commander-explained";
// Pool's paragraph quotes the threshold at which the segment fills. It comes from the
// scoring module rather than the copy so the sentence cannot outlive the arithmetic.
import { POOL_FULL_AT } from "../../lib/recs/score";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";

export type FitSegmentKey = "pool" | "roles" | "synergy";

export type FitLegendSegment = {
  key: FitSegmentKey;
  points: number;
  weight: number;
};

const SEGMENT_COLORS: Record<FitSegmentKey, string> = {
  pool: "var(--accent-dim)",
  roles: "var(--accent-mid)",
  synergy: "var(--accent)",
};

type FitLegendProps = {
  segments: FitLegendSegment[];
  score: number;
  width: "desktop" | "phone";
  /**
   * Start expanded. The route never passes it — a reader opens the key
   * themselves — and `/about` does, because a specimen is inert by design and
   * a figure of the collapsed state would show the trigger and none of the
   * three explanations the entry is about.
   */
  defaultOpen?: boolean;
};

export function FitLegend({ segments, score, width, defaultOpen = false }: FitLegendProps) {
  const isPhone = width === "phone";
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  const trigger = (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      aria-label={open ? undefined : explainedCopy.key.openAria}
      onClick={() => setOpen((v) => !v)}
      className={`${TOUCH_HIT_INLINE} my-[13px] cursor-pointer border-0 bg-transparent p-0 font-sans text-[13px] text-[color:var(--accent-text)] underline underline-offset-2 md:my-[6px]`}
      style={isPhone ? { alignSelf: "flex-start", marginTop: 21 } : { marginLeft: "auto" }}
    >
      {open ? explainedCopy.key.close : explainedCopy.key.open}
    </button>
  );

  return (
    <>
      <div
        className="flex flex-wrap items-center"
        style={{ gap: isPhone ? "8px 18px" : 24, marginTop: 12 }}
      >
        {segments.map((seg) => (
          <div
            key={seg.key}
            className="flex items-center"
            style={{ gap: isPhone ? 5 : 6 }}
          >
            <span
              aria-hidden
              className="block shrink-0"
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: SEGMENT_COLORS[seg.key],
              }}
            />
            <span
              className="font-sans"
              style={{ fontSize: 13, color: "var(--fg-body)" }}
            >
              {explainedCopy.legend[seg.key]}
            </span>
            <span
              className="font-mono"
              style={{ fontSize: 12, color: "var(--fg)" }}
              aria-label={explainedCopy.legend.segmentAria(
                explainedCopy.legend[seg.key],
                seg.points,
                seg.weight,
              )}
            >
              {seg.points}
              <span aria-hidden style={{ color: "var(--fg-faint)" }}>
                /{seg.weight}
              </span>
            </span>
          </div>
        ))}
        {!isPhone && trigger}
      </div>

      {isPhone && trigger}

      {open && (
        <div id={panelId} className="mt-[14px]">
          {segments.map((seg) => (
            <KeyRow
              key={seg.key}
              label={explainedCopy.key[seg.key].label}
              color={SEGMENT_COLORS[seg.key]}
              points={seg.points}
              weight={seg.weight}
              isPhone={isPhone}
            >
              {seg.key === "pool"
                ? explainedCopy.key.pool[isPhone ? "bodyMobile" : "body"](POOL_FULL_AT)
                : explainedCopy.key[seg.key][isPhone ? "bodyMobile" : "body"]}
            </KeyRow>
          ))}
          <KeyRow
            label={explainedCopy.key.total}
            points={score}
            weight={segments.reduce((sum, seg) => sum + seg.weight, 0)}
            isPhone={isPhone}
          />
        </div>
      )}
    </>
  );
}

/**
 * One line of the key: what a segment is, then its points, in one right-hand column the last line totals. The points
 * and their weights both add up, so the key shows its sum without printing it as a sentence. The total has no swatch
 * and no explanation, and takes a stronger rule above it.
 */
function KeyRow({ label, color, points, weight, isPhone, children }: {
  label: string;
  color?: string;
  points: number;
  weight: number;
  isPhone: boolean;
  children?: ReactNode;
}) {
  const isTotal = color === undefined;
  return (
    <div
      className={`grid items-baseline gap-x-[16px] gap-y-[6px] border-0 border-t border-solid py-[12px] ${
        isTotal ? "border-t-[color:var(--border-strong)] pb-0" : "border-t-[color:var(--border)]"
      } ${isPhone || isTotal ? "grid-cols-[1fr_auto]" : "grid-cols-[92px_1fr_64px]"}`}
    >
      <span className="flex items-baseline gap-[7px] font-sans text-[13.5px] font-semibold text-[color:var(--fg)]">
        {/* The name and its points are one spoken fact, ahead of the explanation. */}
        <span className="sr-only">{explainedCopy.legend.segmentAria(label, points, weight)}</span>
        {color && (
          <span aria-hidden className="block size-[10px] shrink-0 rounded-[3px]" style={{ background: color }} />
        )}
        <span aria-hidden>{label}</span>
      </span>
      {children && (
        <p
          className={`m-0 text-pretty text-[12.5px] leading-[1.55] text-[color:var(--fg-muted)] ${
            isPhone ? "order-last col-span-full" : ""
          }`}
        >
          {children}
        </p>
      )}
      <span aria-hidden className="text-right font-mono text-[13.5px] font-semibold text-[color:var(--fg)]">
        {points}
        <span className="font-normal text-[color:var(--fg-faint)]">/{weight}</span>
      </span>
    </div>
  );
}
