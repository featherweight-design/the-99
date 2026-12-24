import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { deckCutsCopy } from "../../lib/copy/deck-cuts";
import { CutsWaiting, expectedCountRows } from "./cuts-waiting";

const copy = deckCutsCopy.panel;
const facts = { over: 4, bodySize: 99, total: 104, commander: "Zimone", rows: { role: 2, rest: 3 } };
const shape = () => document.querySelector("[data-tool-waiting]")!;

afterEach(cleanup);

describe("CutsWaiting", () => {
  it("draws the lead the page already knows, a shape per expected row, and nothing to press", () => {
    render(<CutsWaiting {...facts} review={false} />);
    expect(shape().getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText(copy.overLead("Four", 99))).toBeTruthy();
    expect(screen.getByText(copy.deeper.offerTitle(4))).toBeTruthy();
    expect(shape().querySelectorAll("li")).toHaveLength(5);
    expect(shape().querySelector("button")).toBeNull();
    // The hub's focus waits for the real heading.
    expect(document.getElementById("cuts-heading")).toBeNull();
  });

  it("draws no offer for a past run, and no count at the line", () => {
    const { rerender } = render(<CutsWaiting {...facts} review />);
    expect(screen.queryByText(copy.deeper.offerTitle(4))).toBeNull();
    rerender(<CutsWaiting {...facts} over={0} review={false} />);
    expect(shape().querySelectorAll("li")).toHaveLength(0);
  });
});

describe("expectedCountRows", () => {
  const card = (cmc: number, quantity = 1, typeLine = "Creature") => ({ cmc, quantity, typeLine });
  const role = (r: "ramp" | "land", have: number, target: number) => ({ role: r, have, target });

  it("counts a row per role over its target, lands among the plain ones, then the curve and EDHREC", () => {
    expect(expectedCountRows([card(3, 5), card(8), card(0, 40, "Basic Land")], [role("ramp", 12, 10), role("land", 40, 37)])).toEqual({ role: 1, rest: 4 });
    // Seven or more is the fullest slot itself: one curve row, not two.
    expect(expectedCountRows([card(3), card(8, 4)], [role("ramp", 10, 10)])).toEqual({ role: 0, rest: 2 });
    expect(expectedCountRows([], [])).toEqual({ role: 0, rest: 1 });
  });
});
