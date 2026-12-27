"use client";

import { cardMarkCopy } from "../../lib/copy/card-mark";
import { CardFactMark } from "./card-fact-mark";
import { ComboGlyph } from "./combo-glyph";
import { FactTooltip } from "./fact-tooltip";
import type { FoldMark } from "./folded-marks";

/**
 * A deck tile's bracket marks and combo mark, last on the caption's meta line, with `+N` for the ones that do not fit.
 *
 * The group takes the room the line has LEFT (`flex-1`, its own size container), and the marks fold by that width: what sits
 * before them (dot, glint, chip, count, lock, `!`) varies per card, so neither the tile's width nor a count of marks says what
 * fits. A mark is 16px with 6px between, so `n` marks need `22n - 6`, and `k` marks before a `+N` need `22k + 14`. As on the
 * deck row (`foldsFrom`), a `+N` always counts two or more: a lone hidden mark takes the `+1`'s own room. Under 14px (16 for a
 * card with one mark) nothing is drawn: the lock and the chip never yield, and the tile's trigger speaks every mark.
 *
 * Every class is spelled whole so Tailwind sees it.
 */
const ALL_FIT: Record<number, string> = {
  1: "hidden @min-[16px]:inline-flex",
  2: "hidden @min-[38px]:inline-flex",
  3: "hidden @min-[60px]:inline-flex",
  4: "hidden @min-[82px]:inline-flex",
  5: "hidden @min-[104px]:inline-flex",
};
/** The mark at this index beside a `+N`: there is room for it, the marks before it and the figure. */
const BESIDE_PLUS = ["hidden @min-[36px]:inline-flex", "hidden @min-[58px]:inline-flex", "hidden @min-[80px]:inline-flex"];
/** The `+N` after `k` marks: from where they and it fit, up to where one more mark does. */
const PLUS_AFTER = [
  "hidden @min-[14px]:@max-[36px]:inline",
  "hidden @min-[36px]:@max-[58px]:inline",
  "hidden @min-[58px]:@max-[80px]:inline",
];
/** The last `+N`, which counts two: up to where every one of the `n` marks fits. */
const PLUS_TWO: Record<number, string> = {
  2: "hidden @min-[14px]:@max-[38px]:inline",
  3: "hidden @min-[36px]:@max-[60px]:inline",
  4: "hidden @min-[58px]:@max-[82px]:inline",
  5: "hidden @min-[80px]:@max-[104px]:inline",
};

export function TileMarks({ marks }: { marks: readonly FoldMark[] }) {
  const n = marks.length;
  if (n === 0) return null;
  return (
    <span className="@container flex h-[16px] min-w-0 flex-1 items-center gap-[6px]" data-testid="tile-fact-marks">
      {marks.map((m, i) => (
        <span
          key={m.kind === "fact" ? m.fact : "combo"}
          className={`flex-none ${i < n - 2 ? BESIDE_PLUS[i] : ALL_FIT[n]}`}
          data-mark={m.kind === "fact" ? m.fact : "combo"}
        >
          {m.kind === "fact" ? (
            <FactTooltip fact={m.fact}>
              <CardFactMark fact={m.fact} silent />
            </FactTooltip>
          ) : (
            m.glyph
          )}
        </span>
      ))}
      {marks.slice(0, Math.max(n - 1, 0)).map((_, k) => (
        // The visibility sits outside the tooltip's own wrapper, so an inactive tier is no flex item (as `FoldedMarks`).
        <span key={k} className={`flex-none ${k === n - 2 ? PLUS_TWO[n] : PLUS_AFTER[k]}`} data-fold="">
          <FactTooltip
            lines={marks.slice(k).map((m) =>
              m.kind === "fact" ? (
                <>
                  <CardFactMark fact={m.fact} />
                  {cardMarkCopy[m.fact]}
                </>
              ) : (
                <>
                  <ComboGlyph />
                  {m.sentence}
                </>
              ),
            )}
          >
            {/* The Collection tile's `+N`: `--fg-faint`, subordinate to the marks it stands in for. */}
            <span aria-hidden="true" className="font-semibold" style={{ color: "var(--fg-faint)" }}>
              +{n - k}
            </span>
          </FactTooltip>
        </span>
      ))}
    </span>
  );
}
