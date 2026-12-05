// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { maybeCopy } from "../../lib/copy/maybe";
import { DeckMaybeCtx, type DeckMaybeValue } from "../decks/deck-maybe-handle";
import { CardModalMaybe } from "./card-modal-maybe";

afterEach(cleanup);

function handle(over: Partial<NonNullable<DeckMaybeValue>> = {}): NonNullable<DeckMaybeValue> {
  return { deckId: "d1", cards: [], spent: new Map(), pressing: null, add: vi.fn(), remove: vi.fn(), unpark: vi.fn(), restore: vi.fn(), undo: vi.fn(), park: vi.fn(), send: vi.fn(), holds: () => false, ...over };
}

function draw(value: DeckMaybeValue) {
  return render(
    <DeckMaybeCtx.Provider value={value}>
      <CardModalMaybe oracleId="o1" name="Sol Ring" />
    </DeckMaybeCtx.Provider>,
  );
}

describe("CardModalMaybe", () => {
  it("draws nothing without a deck's box", () => {
    const { container } = render(<CardModalMaybe oracleId="o1" name="Sol Ring" />);
    expect(container.firstChild).toBeNull();
  });

  it("sends the card with the details source", () => {
    const h = handle();
    draw(h);
    fireEvent.click(screen.getByRole("button", { name: maybeCopy.sendAria("Sol Ring") }));
    expect(h.park).toHaveBeenCalledWith({ oracleId: "o1", name: "Sol Ring" }, "details");
    expect(screen.getByText(maybeCopy.send)).toBeTruthy();
  });

  it("lit when the box holds the card, and pressing takes it off", () => {
    const h = handle({ holds: () => true });
    draw(h);
    fireEvent.click(screen.getByRole("button", { name: maybeCopy.onBoardAria("Sol Ring") }));
    expect(h.unpark).toHaveBeenCalledWith({ oracleId: "o1", name: "Sol Ring" });
    expect(h.park).not.toHaveBeenCalled();
    expect(screen.getByText(maybeCopy.onBoard)).toBeTruthy();
  });

  it("ignores a press while its own move is in flight", () => {
    const h = handle({ pressing: "o1" });
    draw(h);
    fireEvent.click(screen.getByRole("button", { name: maybeCopy.sendAria("Sol Ring") }));
    expect(h.park).not.toHaveBeenCalled();
  });
});
