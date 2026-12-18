import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SampleHand, SampleHandDoor, type HandCard } from "./sample-hand";
import { sampleHandCopy as copy } from "../../lib/copy/sample-hand";

afterEach(cleanup);

const land = (i: number): HandCard => ({ oracleId: `land-${i}`, name: `Land ${i}`, typeLine: "Basic Land — Forest", imageUri: null, quantity: 1 });
const spell = (i: number): HandCard => ({ oracleId: `spell-${i}`, name: `Spell ${i}`, typeLine: "Instant", quantity: 1 });
/** 39 lands in 99, the handoff's fixture shape. */
const DECK = [...Array.from({ length: 39 }, (_, i) => land(i)), ...Array.from({ length: 60 }, (_, i) => spell(i))];

const box = () => screen.getByRole("group", { name: /^Sample hand/ });
const hand = () => within(box()).getAllByRole("listitem").filter((li) => li.closest("[data-hand]"));
const button = (name: string) => within(box()).getByRole("button", { name });

describe("SampleHand", () => {
  it("deals 7 on open, under the band's count, with the deck's land odds", () => {
    render(<SampleHand cards={DECK} />);
    expect(hand()).toHaveLength(7);
    expect(within(box()).getByText(copy.count(7))).toBeTruthy();
    expect(within(box()).getByText(copy.rows.opening)).toBeTruthy();
    expect(within(box()).getByText("76%")).toBeTruthy();
    expect(within(box()).getByText(copy.foot(39, 99))).toBeTruthy();
  });

  it("is Instant: New hand, the free mulligan and Draw answer in the same frame", () => {
    render(<SampleHand cards={DECK} />);
    fireEvent.click(button(copy.newHand));
    expect(hand()).toHaveLength(7);
    fireEvent.click(button(copy.mulliganButton));
    expect(box().querySelector("[data-hand-caption]")?.textContent).toContain(copy.mulligan(1));
    fireEvent.click(button(copy.draw));
    fireEvent.click(button(copy.draw));
    expect(within(box()).getByText(copy.turn(2))).toBeTruthy();
    expect(within(box()).getByRole("button", { name: new RegExp(`, turn 2$`) })).toBeTruthy();
  });

  it("asks for a card on the bottom from the second mulligan, and keeps Put on the bottom unavailable until it's marked", () => {
    render(<SampleHand cards={DECK} />);
    fireEvent.click(button(copy.mulliganButton));
    fireEvent.click(button(copy.mulliganButton));
    expect(within(box()).getByText(copy.pick(1))).toBeTruthy();
    const put = button(copy.putBottom);
    expect(put).toHaveProperty("disabled", true);
    const first = within(hand()[0]!).getByRole("button");
    // The pressed Mulligan unmounted and Put on the bottom waits on a pick, so focus went to the first card.
    expect(document.activeElement).toBe(first);
    fireEvent.click(first);
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(within(first).getByText(copy.picked)).toBeTruthy();
    expect(put).toHaveProperty("disabled", false);
    fireEvent.click(put);
    expect(hand()).toHaveLength(6);
    expect(within(box()).getByText(copy.count(6))).toBeTruthy();
    expect(document.activeElement).toBe(button(copy.mulliganButton));
  });

  it("dims Draw with its reason once the library is empty", () => {
    render(<SampleHand cards={DECK.slice(0, 9)} />);
    fireEvent.click(button(copy.draw));
    fireEvent.click(button(copy.draw));
    expect(button(copy.draw)).toHaveProperty("disabled", true);
    expect(within(box()).getByText(copy.libraryEmpty)).toBeTruthy();
  });

  it("deals again each time the key rises, and keeps the hand when it falls", () => {
    const random = vi.spyOn(Math, "random");
    const { rerender } = render(<SampleHand cards={DECK} dealKey={0} />);
    const before = random.mock.calls.length;
    rerender(<SampleHand cards={DECK} dealKey={1} />);
    expect(random.mock.calls.length).toBeGreaterThan(before);
    const after = random.mock.calls.length;
    rerender(<SampleHand cards={DECK} dealKey={0} />);
    expect(random.mock.calls.length).toBe(after);
    random.mockRestore();
  });

  it("deals again when the deck's cards change, not when the same list arrives again", () => {
    const random = vi.spyOn(Math, "random");
    const { rerender } = render(<SampleHand cards={DECK} />);
    const before = random.mock.calls.length;
    rerender(<SampleHand cards={[...DECK]} />);
    expect(random.mock.calls.length).toBe(before);
    rerender(<SampleHand cards={DECK.slice(1)} />);
    expect(random.mock.calls.length).toBeGreaterThan(before);
    random.mockRestore();
  });

  it("names both reasons when Mulligan and Draw are both unavailable", () => {
    render(<SampleHand cards={DECK.slice(0, 7)} />);
    for (let i = 0; i < 6; i++) {
      fireEvent.click(button(copy.mulliganButton));
      if (i > 0) {
        fireEvent.click(within(hand()[0]!).getByRole("button"));
        for (let k = 1; k < i; k++) fireEvent.click(within(hand()[k]!).getByRole("button"));
        fireEvent.click(button(copy.putBottom));
      }
    }
    expect(button(copy.mulliganButton)).toHaveProperty("disabled", true);
    expect(document.activeElement).toBe(button(copy.newHand));
    // Five went under a library of none; draw them all.
    for (let i = 0; i < 5; i++) fireEvent.click(button(copy.draw));
    expect(button(copy.draw)).toHaveProperty("disabled", true);
    expect(within(box()).getByText(copy.mulliganCap)).toBeTruthy();
    expect(within(box()).getByText(copy.libraryEmpty)).toBeTruthy();
  });

  it("says why there's no hand under 7 cards, and is still the landing target", () => {
    render(<SampleHand cards={DECK.slice(0, 5)} />);
    expect(screen.getByText(copy.tooFew(5))).toBeTruthy();
    expect(document.querySelector('[data-stats-card="hand"]')).toBeTruthy();
  });
});

describe("SampleHandDoor", () => {
  it("names the opening odds and opens the hand on press", () => {
    const onOpen = vi.fn();
    render(<SampleHandDoor lands={39} library={99} onOpen={onOpen} />);
    expect(screen.getByText(copy.doorClause(76, 39))).toBeTruthy();
    fireEvent.click(screen.getByRole("button"));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("is absent on a deck under 7 cards", () => {
    const { container } = render(<SampleHandDoor lands={2} library={5} onOpen={() => {}} />);
    expect(container.textContent).toBe("");
  });
});
