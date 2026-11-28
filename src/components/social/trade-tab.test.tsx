// @vitest-environment jsdom
// The trade box's feet (friend trades PR 5): their offer with a card gone draws Yes but holds it, while No and
// Counter stay pressable; Counter's accessible name says whose offer it counters; and the traded day is the
// calendar day of the reader's zone.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tradeCopy } from "../../lib/copy/trades";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { sparesSearchCopy } from "../../lib/copy/social";
import { tradeDay } from "../../lib/social/when";
import { TradeBox, type TradeBoxProps } from "./trade-tab";

const COLIN = named("Colin");
const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";

const box = (over: Partial<TradeBoxProps> = {}): TradeBoxProps => ({
  friend: COLIN,
  state: "look",
  fromThem: [{ oracleId: A, name: "Arcane Signet", imageUri: null, gone: true }],
  fromYou: [{ oracleId: B, name: "Brainstorm", imageUri: null }],
  prices: { store: "manapool", cents: {}, dated: null },
  daysLeft: 9,
  busy: null,
  onAnswer: vi.fn(),
  onCounter: vi.fn(),
  ...over,
});

afterEach(cleanup);

describe("TradeBox", () => {
  it("holds Yes on their offer with a card gone, and leaves No and Counter pressable", () => {
    render(<TradeBox {...box()} />);
    expect(screen.getByTestId("spare-yes")).toBeDisabled();
    expect(screen.getByTestId("spare-no")).toBeEnabled();
    expect(screen.getByTestId("trade-counter")).toBeEnabled();
  });

  it("names whose offer Counter counters", () => {
    render(<TradeBox {...box({ state: "theirs", fromThem: [{ oracleId: A, name: "Arcane Signet", imageUri: null }] })} />);
    expect(screen.getByTestId("trade-counter")).toHaveAttribute("aria-label", plain(tradeCopy.counterAria(COLIN)));
  });
});

describe("the composing box holds one shape (addendum B1 to B3)", () => {
  it("draws the total and the store line with no card on either side", () => {
    render(<TradeBox {...box({ state: "draft", fromThem: [], fromYou: [], prices: { store: "manapool", cents: {}, dated: { when: "Friday", behind: false } } })} />);
    expect(screen.getAllByTestId("trade-total").map((e) => e.textContent)).toEqual(["$0.00", "$0.00"]);
    expect(screen.getByTestId("trade-store").textContent).not.toBe("");
  });

  it("draws no total for an empty side once the box is only being looked at", () => {
    render(<TradeBox {...box({ state: "look", fromThem: [], fromYou: [] })} />);
    expect(screen.queryByTestId("trade-total")).toBeNull();
  });
});

describe("the picker's copy", () => {
  it("puts thousands separators in the result line", () => {
    expect(sparesSearchCopy.result(38, 2926)).toContain("2,926");
  });

  it("names the hidden picked cards, one or many", () => {
    expect(tradeCopy.pick.hidden(["Ghalta"])).toBe("Not shown here: Ghalta, in the trade above.");
    expect(tradeCopy.pick.hidden(["A", "B"])).toBe("Not shown here: 2 cards in the trade above.");
  });

  it("speaks the price in Add's name when there is one", () => {
    expect(tradeCopy.addAria("Ghalta", "$14.50")).toBe("Add Ghalta, $14.50 to the trade");
    expect(tradeCopy.addAria("Ghalta")).toBe("Add Ghalta to the trade");
  });
});

describe("tradeDay", () => {
  it("is the calendar day in the zone asked for", () => {
    const late = new Date("2026-11-27T03:00:00Z");
    expect(tradeDay(late, "UTC")).toBe("Nov 27");
    expect(tradeDay(late, "America/Los_Angeles")).toBe("Nov 26");
  });
});
