// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const stub = vi.hoisted(() => ({ promote: vi.fn(), unpark: vi.fn(), undo: vi.fn(), open: vi.fn() }));

vi.mock("../../app/decks/maybe-actions", () => ({ promoteMaybeCard: stub.promote, unparkCard: stub.unpark, undoMaybeMove: stub.undo }));
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({
  cardDetailCopy: { triggerAria: (name: string) => `View details for ${name}` },
  useCardDetail: () => ({ open: stub.open }),
  useCardDetailIfAny: () => ({ open: stub.open }),
  useCardIntent: () => ({}),
  useCardIntentIfAny: () => ({}),
}));

import { cardMenuCopy, maybeCopy } from "../../lib/copy/maybe";
import type { MaybeUndo } from "../../lib/decks/maybe";
import type { MaybeCard } from "../../lib/decks/maybe-read";
import { DeckMaybeProvider } from "./deck-maybe-context";
import { useDeckMaybe } from "./deck-maybe-handle";
import { MAYBE_FOLD_KEY, MaybeBox } from "./maybe-box";
import { DECK_VIEW_KEY } from "./group-toggle";

const DECK = "00000000-0000-4000-8000-0000000000d1";
const card = (n: number, over: Partial<MaybeCard> = {}): MaybeCard => ({
  oracleId: `c${n}`, name: `Card ${n}`, manaCost: "{1}{G}", typeLine: null, owned: n % 2 === 0, imageUri: null, ...over,
});
const draw = (cards: MaybeCard[]) => render(<DeckMaybeProvider deckId={DECK} cards={cards}><MaybeBox /></DeckMaybeProvider>);
/** A row's ⋮, then one of its rows: Add to deck (`add`) or Remove from Maybeboard (`remove`). */
function pick(name: string, row: "add" | "remove") {
  fireEvent.click(screen.getAllByRole("button", { name: cardMenuCopy.trigger(name) })[0]);
  fireEvent.click(document.querySelector(`[data-card-menu-row="${row}"]`)!);
}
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
    expect(screen.getByRole("button", { name: `${maybeCopy.box.label} · 2` })).toBeTruthy();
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
  const undoButton = (name: string) => screen.getByRole("button", { name: maybeCopy.undo.actionAria(name) });

  it("Add to deck draws the spent slot at the press, then Undo hands the move's own inverse back", async () => {
    const { container } = draw([card(1)]);
    pick("Card 1", "add");
    // The slot stands in the card's place, before the action has answered.
    expect(container.querySelector('[data-maybe-undo="added"]')).toBeTruthy();
    expect(container.querySelector("[data-maybe-row]")).toBeNull();
    expect(screen.getByText(maybeCopy.undo.added("Card 1"))).toBeTruthy();
    await waitFor(() => expect(stub.promote).toHaveBeenCalledWith(DECK, "c1"));
    expect(screen.queryByRole("status")).toBeNull();
    await act(async () => { fireEvent.click(undoButton("Card 1")); });
    expect(stub.undo).toHaveBeenCalledWith(DECK, undoToken);
    await waitFor(() => expect(container.querySelector("[data-maybe-undo]")).toBeNull());
  });

  it("Undo keeps the card in its place until the revalidated cards bring it back (#3741)", async () => {
    const { container, rerender } = draw([card(1), card(2)]);
    pick("Card 1", "add");
    await waitFor(() => expect(stub.promote).toHaveBeenCalled());
    // The revalidate drops the card; the slot holds its place.
    rerender(<DeckMaybeProvider deckId={DECK} cards={[card(2)]}><MaybeBox /></DeckMaybeProvider>);
    await act(async () => { fireEvent.click(undoButton("Card 1")); });
    await waitFor(() => expect(stub.undo).toHaveBeenCalled());
    // The Undo answered before the cards did: no placeholder, and the card is drawn where it was, not missing.
    await waitFor(() => expect(container.querySelector("[data-maybe-undo]")).toBeNull());
    const rows = () => [...container.querySelectorAll("[data-maybe-row]")].map((r) => r.textContent ?? "");
    expect(rows().length).toBe(2);
    expect(rows()[0]).toContain("Card 1");
    rerender(<DeckMaybeProvider deckId={DECK} cards={[card(1), card(2)]}><MaybeBox /></DeckMaybeProvider>);
    expect(rows().length).toBe(2);
    expect(rows()[0]).toContain("Card 1");
  });

  it("the ✕ leaves a removed slot in the card's place, and the count drops at once", async () => {
    const { container } = draw([card(1), card(2)]);
    pick("Card 1", "remove");
    expect(container.querySelector('[data-maybe-undo="removed"]')).toBeTruthy();
    expect(screen.getByText(maybeCopy.undo.removed("Card 1"))).toBeTruthy();
    expect(screen.getByRole("button", { name: `${maybeCopy.box.label} · 1` })).toBeTruthy();
    await waitFor(() => expect(stub.unpark).toHaveBeenCalledWith(DECK, "c1"));
  });

  it("an Undo pressed before the action answers waits for the move's token", async () => {
    let answer: (v: unknown) => void = () => {};
    stub.unpark.mockReturnValue(new Promise((r) => { answer = r; }));
    draw([card(1)]);
    pick("Card 1", "remove");
    fireEvent.click(undoButton("Card 1"));
    expect(stub.undo).not.toHaveBeenCalled();
    await act(async () => { answer({ ok: true, changed: true, undo: undoToken }); });
    await waitFor(() => expect(stub.undo).toHaveBeenCalledWith(DECK, undoToken));
  });

  it("a move with no undo token clears its slot rather than leaving it stuck", async () => {
    stub.unpark.mockResolvedValue({ ok: true, changed: false, undo: null });
    const { container } = draw([card(1)]);
    pick("Card 1", "remove");
    await act(async () => { fireEvent.click(undoButton("Card 1")); });
    expect(stub.undo).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelector("[data-maybe-undo]")).toBeNull());
  });

  it("draws the spent slot as a tile in Card view", () => {
    window.localStorage.setItem(DECK_VIEW_KEY, "card");
    const { container } = draw([card(1)]);
    pick("Card 1", "remove");
    expect(container.querySelector('li[data-maybe-undo="removed"]')).toBeTruthy();
    expect(container.querySelector("[data-maybe-tile]")).toBeNull();
  });

  it("a refusal takes the slot back and is said in the action's own words", async () => {
    stub.promote.mockResolvedValue({ ok: false, message: maybeCopy.error.inDeck });
    const { container } = draw([card(1)]);
    pick("Card 1", "add");
    expect(await screen.findByText(maybeCopy.error.inDeck)).toBeTruthy();
    expect(container.querySelector("[data-maybe-undo]")).toBeNull();
    expect(container.querySelector("[data-maybe-row]")).toBeTruthy();
  });

  it("a press from another surface drops the card's stale slot", async () => {
    function Elsewhere() {
      const h = useDeckMaybe();
      return <button onClick={() => h?.unpark({ oracleId: "c1", name: "Card 1" })}>elsewhere</button>;
    }
    const { container } = render(<DeckMaybeProvider deckId={DECK} cards={[card(1)]}><MaybeBox /><Elsewhere /></DeckMaybeProvider>);
    pick("Card 1", "remove");
    expect(container.querySelector('[data-maybe-undo="removed"]')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "elsewhere" }));
    await waitFor(() => expect(container.querySelector("[data-maybe-undo]")).toBeNull());
    expect(container.querySelector("[data-maybe-row]")).toBeTruthy();
  });

  it("a thrown action says the move did not go through", async () => {
    stub.promote.mockRejectedValue(new Error("digest"));
    draw([card(1)]);
    pick("Card 1", "add");
    expect(await screen.findByText(maybeCopy.error.fallback)).toBeTruthy();
  });

  it("a row has one end control, the ⋮, holding Add to deck then Remove from Maybeboard (addendum-move N5)", () => {
    const { container } = draw([card(1)]);
    expect(screen.queryByRole("button", { name: /^Add Card 1|^Add to deck$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove Card 1/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: cardMenuCopy.trigger("Card 1") }));
    const rows = [...document.querySelectorAll("[data-card-menu-row]")].map((r) => r.textContent);
    expect(rows).toEqual([cardMenuCopy.add, cardMenuCopy.removeFromBoard]);
    expect(container.querySelector("[data-maybe-row]")).toBeTruthy();
  });

  it("a tile has the ⋮ in its caption and no Add to deck foot", () => {
    window.localStorage.setItem(DECK_VIEW_KEY, "card");
    draw([card(1)]);
    expect(screen.queryByRole("button", { name: /^Add Card 1|^Add to deck$/ })).toBeNull();
    expect(screen.getByRole("button", { name: cardMenuCopy.trigger("Card 1") })).toBeTruthy();
  });

  it("the name opens the card's details", () => {
    draw([card(1)]);
    fireEvent.click(screen.getByRole("button", { name: "Card 1" }));
    expect(stub.open).toHaveBeenCalledWith("c1", expect.any(Array), undefined, expect.anything());
  });
});
