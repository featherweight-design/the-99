// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CARD_FACTS } from "../../lib/copy/card-mark";
import { comboAwarenessCopy } from "../../lib/copy/combo-awareness";
import { ComboGlyph } from "./combo-glyph";
import type { FoldMark } from "./folded-marks";
import { TileMarks } from "./tile-marks";

afterEach(cleanup);

const MARK = 16;
const PLUS = 14;
const GAP = 6;

const all: FoldMark[] = [
  ...CARD_FACTS.map((fact) => ({ kind: "fact" as const, fact })),
  { kind: "combo", sentence: comboAwarenessCopy.keyWord, glyph: <ComboGlyph /> },
];

/** jsdom lays nothing out, so a tier's container-query classes are read as the browser would at this group width. */
function drawnAt(el: Element, width: number): boolean {
  const min = Number(/@min-\[(\d+)px\]/.exec(el.className)?.[1]);
  const max = Number(/@max-\[(\d+)px\]/.exec(el.className)?.[1] ?? Infinity);
  expect(min, el.className).toBeGreaterThan(0);
  return width >= min && width < max;
}

describe("TileMarks folds by the room the meta line has left", () => {
  for (const n of [1, 2, 3, 4, 5]) {
    it(`accounts for all ${n} marks at every width, inside the room, with one +N at most and never a +1`, () => {
      const { container } = render(<TileMarks marks={all.slice(-n)} />);
      const marks = [...container.querySelectorAll("[data-mark]")];
      const folds = [...container.querySelectorAll("[data-fold]")];
      for (let width = n === 1 ? MARK : PLUS; width <= 140; width++) {
        const shown = marks.map((el) => drawnAt(el, width));
        const plus = folds.filter((el) => drawnAt(el, width)).map((el) => Number(el.textContent));
        const drawn = shown.filter(Boolean).length;
        expect(plus.length, `${width}px`).toBe(drawn === n ? 0 : 1);
        expect(drawn + (plus[0] ?? 0), `${width}px`).toBe(n);
        expect(plus[0], `${width}px`).not.toBe(1);
        // The first marks are the ones drawn.
        expect(shown.lastIndexOf(true), `${width}px`).toBe(drawn - 1);
        const items = drawn + plus.length;
        expect(drawn * MARK + plus.length * PLUS + (items - 1) * GAP, `${width}px`).toBeLessThanOrEqual(width);
      }
    });
  }

  it("draws nothing for no marks", () => {
    expect(render(<TileMarks marks={[]} />).container.innerHTML).toBe("");
  });
});
