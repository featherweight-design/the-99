// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const stub = vi.hoisted(() => ({ promote: vi.fn(), unpark: vi.fn(), undo: vi.fn(), open: vi.fn() }));

vi.mock("../../app/decks/maybe-actions", () => ({ promoteMaybeCard: stub.promote, unparkCard: stub.unpark, undoMaybeMove: stub.undo }));
vi.mock("../cards/card-detail-provider", () => ({
  cardDetailCopy: { triggerAria: (name: string) => `View details for ${name}` },
  useCardDetail: () => ({ open: stub.open }),
  useCardDetailIfAny: () => ({ open: stub.open }),
  useCardIntent: () => ({}),
  useCardIntentIfAny: () => ({}),
}));

import { maybeCopy } from "../../lib/copy/maybe";
import type { MaybeUndo } from "../../lib/decks/maybe";
import type { MaybeCard } from "../../lib/decks/maybe-read";
import { DeckMaybeProvider } from "./deck-maybe-context";
import { MAYBE_FOLD_KEY, MaybeBox } from "./maybe-box";
import { DECK_VIEW_KEY } from "./group-toggle";

const DECK = "00000000-0000-4000-8000-0000000000d1";
const card = (n: number, over: Partial<MaybeCard> = {}): MaybeCard => ({
  oracleId: `c${n}`, name: `Card ${n}`, manaCost: "{1}{G}", owned: n % 2 === 0, imageUri: null, ...over,
});
const draw = (cards: MaybeCard[]) => render(<DeckMaybeProvider deckId={DECK} cards={cards}><MaybeBox /></DeckMaybeProvider>);
const undoToken: MaybeUndo = { op: "unpark", oracleId: "c1", source: "search", addedAt: null };

beforeEach(() => {
  for (const f of Object.values(stub)) f.mockReset();
  stub.promote.mockResolvedValue({ ok: true, changed: true, undo: undoToken });
  stub.unpark.mockResolvedValue({ ok: true, changed: true, undo: undoToken });
  stub.undo.mockResolvedValue({ ok: true, changed: true, undo: undoToken });
  window.localStorage.clear();
});
afterEach(cleanup);

describe("MaybeBox presence and states", () => {
  it("draws nothing outside a provider", () => {
    const { container } = render(<MaybeBox />);
    expect(container.innerHTML).toBe("");
  });

  it("names the box with its count and says once it is not the deck", () => {
    draw([card(1), card(2)]);
    expect(screen.getByRole("heading", { name: `${maybeCopy.box.label} · 2` })).toBeTruthy();
    expect(screen.getAllByText(maybeCopy.box.note).length).toBe(2);
  });

  it("an empty box is the one line, not a list", () => {
    const { container } = draw([]);
    expect(screen.getByText(maybeCopy.box.empty)).toBeTruthy();
    expect(container.querySelector("[data-maybe-row]")).toBeNull();
  });

  it("folds from the band and remembers it for every deck", () => {
    const { container } = draw([card(1)]);
    expect(container.querySelector("[data-maybe-row]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: `${maybeCopy.box.label} · 1` }));
    expect(container.querySelector("[data-maybe-row]")).toBeNull();
    expect(window.localStorage.getItem(MAYBE_FOLD_KEY)).toContain("closed");
  });

  it("draws tiles when the deck's view is Card", () => {
    window.localStorage.setItem(DECK_VIEW_KEY, "card");
    const { container } = draw([card(1)]);
    expect(container.querySelector("[data-maybe-tile]")).toBeTruthy();
    expect(container.querySelector("[data-maybe-row]")).toBeNull();
  });
});

describe("MaybeBox presses", () => {
  it("Add to deck promotes the card and shows the receipt with Undo", async () => {
    draw([card(1)]);
    fireEvent.click(screen.getAllByRole("button", { name: maybeCopy.row.addAria("Card 1") })[0]);
    await waitFor(() => expect(stub.promote).toHaveBeenCalledWith(DECK, "c1"));
    expect(await screen.findByText(maybeCopy.toast.added("Card 1"))).toBeTruthy();
    expect(screen.getByText(maybeCopy.toast.addedDetail)).toBeTruthy();
    // Undo hands the move's own inverse back to the server, then says the card is back.
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: maybeCopy.toast.undo })); });
    expect(stub.undo).toHaveBeenCalledWith(DECK, undoToken);
    expect(await screen.findByText(maybeCopy.toast.undone("Card 1"))).toBeTruthy();
  });

  it("the ✕ removes the card from the box with its own receipt", async () => {
    draw([card(1)]);
    fireEvent.click(screen.getAllByRole("button", { name: maybeCopy.row.removeAria("Card 1") })[0]);
    await waitFor(() => expect(stub.unpark).toHaveBeenCalledWith(DECK, "c1"));
    expect(await screen.findByText(maybeCopy.toast.removed("Card 1"))).toBeTruthy();
  });

  it("a refusal is said in the action's own words and leaves no Undo", async () => {
    stub.promote.mockResolvedValue({ ok: false, message: maybeCopy.error.inDeck });
    draw([card(1)]);
    fireEvent.click(screen.getAllByRole("button", { name: maybeCopy.row.addAria("Card 1") })[0]);
    expect(await screen.findByText(maybeCopy.error.inDeck)).toBeTruthy();
    expect(screen.queryByRole("button", { name: maybeCopy.toast.undo })).toBeNull();
  });

  it("a thrown action says the move did not go through", async () => {
    stub.promote.mockRejectedValue(new Error("digest"));
    draw([card(1)]);
    fireEvent.click(screen.getAllByRole("button", { name: maybeCopy.row.addAria("Card 1") })[0]);
    expect(await screen.findByText(maybeCopy.error.fallback)).toBeTruthy();
  });

  it("the name opens the card's details", () => {
    draw([card(1)]);
    fireEvent.click(screen.getByRole("button", { name: "Card 1" }));
    expect(stub.open).toHaveBeenCalledWith("c1", expect.any(Array), undefined, expect.anything());
  });
});
