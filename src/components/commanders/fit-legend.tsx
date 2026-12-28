"use client";

// The Fit Hero's legend and the key that explains it (#342, §5.1).
//
// The legend and the key are one component because the desktop trigger sits inside the legend
// row (margin-left:auto) while the panel sits below it, and both read the same open boolean.
// Two instances render at once — one per width — and each holds its own state.

import { Fragment, useId, useState } from "react";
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
        <div
          id={panelId}
          className={isPhone ? "flex flex-col" : "grid"}
          style={
            isPhone
              ? {
                  marginTop: 14,
                  borderTop: "1px solid var(--border)",
                  paddingTop: 14,
                  gap: 14,
                }
              : {
                  marginTop: 14,
                  borderTop: "1px solid var(--border)",
                  paddingTop: 16,
                  gridTemplateColumns: `repeat(${segments.length}, 1fr)`,
                  gap: 18,
                }
          }
        >
          {segments.map((seg) => {
            const def = explainedCopy.key[seg.key];
            return (
              <div key={seg.key}>
                <div
                  className="flex items-center"
                  style={{ gap: 7, marginBottom: 7 }}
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
                    className="font-sans font-[600]"
                    style={{ fontSize: 13.5, color: "var(--fg)" }}
                  >
                    {def.label}
                  </span>
                  <span
                    className="font-mono"
                    style={{
                      fontSize: 10.5,
                      color: "var(--fg-faint)",
                      marginLeft: "auto",
                    }}
                  >
                    {def.weight(seg.weight)}
                  </span>
                </div>
                <p
                  className="m-0"
                  style={{
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: "var(--fg-muted)",
                    textWrap: "pretty",
                  }}
                >
                  {seg.key === "pool"
                    ? explainedCopy.key.pool[isPhone ? "bodyMobile" : "body"](POOL_FULL_AT)
                    : explainedCopy.key[seg.key][isPhone ? "bodyMobile" : "body"]}
                </p>
              </div>
            );
          })}
          <ScoreSum segments={segments} score={score} />
        </div>
      )}
    </>
  );
}

/** The key's closing line: the points above, added up. Each figure keeps its segment's swatch, and the total takes the
    headline score's face, so the sum reads as the number at the top of the box. Spoken as one sentence. */
function ScoreSum({ segments, score }: { segments: FitLegendSegment[]; score: number }) {
  return (
    <div className="col-span-full flex items-center rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[14px] py-[12px]">
      <p className="sr-only">{explainedCopy.key.sum(segments.map((s) => s.points), score)}</p>
      <div
        aria-hidden
        className="flex items-baseline gap-[9px] font-mono text-[17px] font-medium leading-none text-[color:var(--fg)] md:gap-[12px]"
      >
        {segments.map((seg, i) => (
          <Fragment key={seg.key}>
            {i > 0 && <span className="text-[color:var(--fg-muted)]">+</span>}
            <span className="flex items-baseline gap-[6px]">
              <span
                className="block size-[10px] shrink-0 -translate-y-px rounded-[3px]"
                style={{ background: SEGMENT_COLORS[seg.key] }}
              />
              {seg.points}
            </span>
          </Fragment>
        ))}
        <span className="text-[color:var(--fg-muted)]">=</span>
        <span className="text-[26px] font-semibold">{score}</span>
      </div>
    </div>
  );
}
