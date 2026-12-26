// The ⋮ card menu on a deck row and tile (Maybeboard addendum-move N1–N8, READINESS_addendum-move items 1–9): one end
// control in the ✕'s column, Send to Maybeboard leaving the deck list's own spent slot, its refusal under the row, and
// the rows that keep the ✕.

import { act, cleanup, fireEvent, render, screen } from "../../test-utils/render-with-row-wiring";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DeckDetailCard } from "../../lib/decks/grouping";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { cardMenuCopy, maybeCopy } from "../../lib/copy/maybe";

const { removeCardFromDeck } = vi.hoisted(() => ({ removeCardFromDeck: vi.fn() }));
vi.mock("../../app/decks/actions", () => ({ removeCardFromDeck, setBasicQuantity: vi.fn(), setCardLocked: vi.fn(), addCardToDeck: vi.fn() }));

const { DecklistRow } = await import("./decklist-row");
const { DeckCardTile } = await import("./deck-card-tile");
const { CardDetailProvider } = await import("../cards/card-detail-provider");
const { AddOptimisticCardProvider } = await import("./optimistic-deck");
const { DeckMaybeCtx } = await import("./deck-maybe-handle");
const { expectLanding } = await import("./spent-slot-undo");

type Handle = NonNullable<import("./deck-maybe-handle").DeckMaybeValue>;

const sol = {
  oracleId: "o-sol", name: "Sol Ring", typeLine: "Artifact", cardTypeGroup: "Artifacts", owned: true, quantity: 1,
} as DeckDetailCard;

function handle(over: Partial<Handle> = {}): Handle {
  return {
    deckId: "d1", cards: [], spent: new Map(), add: vi.fn(), remove: vi.fn(), unpark: vi.fn(), restore: vi.fn(),
    undo: vi.fn(async () => true), park: vi.fn(), out: vi.fn(() => async () => true), outRefusal: () => null, clearOutRefusal: vi.fn(), send: vi.fn(), sendAll: vi.fn(),
    holds: () => false, ...over,
  };
}

function edits(sent: Record<string, true> = {}) {
  return {
    add: vi.fn(), remove: vi.fn(), markSpent: vi.fn(() => 7), announceUndo: vi.fn(), reportRemoveFailure: vi.fn(),
    deleteRow: vi.fn(), keep: vi.fn(),
    undo: { restore: vi.fn(), reportFailure: vi.fn(), failure: {}, removal: {}, sent },
  };
}

function draw(ui: React.ReactNode, maybe: Handle | null, deck = edits()) {
  render(
    <CardDetailProvider fetchCard={fetchCard}>
      <AddOptimisticCardProvider value={deck}>
        <DeckMaybeCtx.Provider value={maybe}>{ui}</DeckMaybeCtx.Provider>
      </AddOptimisticCardProvider>
    </CardDetailProvider>,
  );
  return deck;
}

const trigger = (name: string) => screen.queryByRole("button", { name: cardMenuCopy.trigger(name) });
const menuRows = () => [...document.querySelectorAll("[data-card-menu-row]")].map((r) => r.textContent);
const pick = (row: "send" | "remove") => act(async () => {
  fireEvent.click(document.querySelector(`[data-card-menu-row="${row}"]`)!);
});

const fetchCard = vi.fn();
beforeEach(() => {
  removeCardFromDeck.mockReset().mockResolvedValue({ ok: true });
  fetchCard.mockReset().mockResolvedValue(null);
});
afterEach(cleanup);

describe("a deck row's ⋮", () => {
  it("takes the ✕'s place: one end control, Send to Maybeboard then Remove from deck", () => {
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, handle());
    expect(screen.queryByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeNull();
    fireEvent.click(trigger("Sol Ring")!);
    expect(menuRows()).toEqual([cardMenuCopy.send, cardMenuCopy.removeFromDeck]);
  });

  it("Send marks THIS removal as a send, runs the box's out with the list source, and takes the row out", async () => {
    const maybe = handle();
    const deck = draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, maybe);
    fireEvent.click(trigger("Sol Ring")!);
    await pick("send");
    expect(deck.markSpent).toHaveBeenCalledWith(sol, "sent");
    expect(maybe.out).toHaveBeenCalledWith({ oracleId: "o-sol", name: "Sol Ring" }, "list");
    expect(deck.remove).toHaveBeenCalledWith(sol);
    expect(removeCardFromDeck).not.toHaveBeenCalled();
  });

  it("a refused send drops the slot quietly (no remove toast); the row draws the reason under itself", async () => {
    const maybe = handle({ out: vi.fn(() => async () => false) });
    const deck = draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, maybe);
    fireEvent.click(trigger("Sol Ring")!);
    await pick("send");
    expect(deck.reportRemoveFailure).toHaveBeenCalledWith("o-sol", "Sol Ring", 7, true);
    cleanup();
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, handle({ outRefusal: () => maybeCopy.error.full }));
    expect(screen.getByText(maybeCopy.error.full)).toBeTruthy();
  });

  it("Remove from deck is the ✕'s own removal", async () => {
    const deck = draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, handle());
    fireEvent.click(trigger("Sol Ring")!);
    await pick("remove");
    expect(deck.markSpent).toHaveBeenCalledWith(sol);
    expect(removeCardFromDeck).toHaveBeenCalledWith("d1", "o-sol");
  });

  it("keeps the ✕ on a stack of several copies, outside a deck's box, and on a read-only list", () => {
    draw(<DecklistRow deckId="d1" card={{ ...sol, quantity: 2 }} newestAsOf={null} />, handle());
    expect(trigger("Sol Ring")).toBeNull();
    cleanup();
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, null);
    expect(trigger("Sol Ring")).toBeNull();
    expect(screen.getByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeTruthy();
    cleanup();
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} readOnly />, handle());
    expect(trigger("Sol Ring")).toBeNull();
  });

  it("a press inside the open menu (the sheet itself, not a row) never reaches the row's open-card-details", async () => {
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} />, handle());
    fireEvent.click(trigger("Sol Ring")!);
    const sheet = document.querySelector("[role='dialog']") as HTMLElement;
    expect(sheet).toBeTruthy();
    await act(async () => { fireEvent.click(sheet); });
    expect(fetchCard).not.toHaveBeenCalled();
  });

  it("draws no ⋮ on the commander's row", () => {
    draw(<DecklistRow deckId="d1" card={{ ...sol, commander: true }} newestAsOf={null} />, handle());
    expect(trigger("Sol Ring")).toBeNull();
  });
});

describe("the spent slot a send leaves", () => {
  it("says where the card went, and its Undo takes the move back quietly", async () => {
    const maybe = handle();
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} spent />, maybe, edits({ "o-sol": true }));
    expect(screen.getByText(maybeCopy.undo.sent("Sol Ring"))).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: addPanelCopy.undo.sentActionAria("Sol Ring") }));
    });
    expect(maybe.undo).toHaveBeenCalledWith("o-sol", true, "promote", expect.any(Function));
  });

  it("reads removed when THIS removal was the ✕, whatever the box holds now", () => {
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} spent />, handle({ holds: () => true }));
    expect(screen.getByText(addPanelCopy.undo.removed("Sol Ring"))).toBeTruthy();
  });

  it("hands focus to Undo when the press that spent it left focus on the page", () => {
    expectLanding("o-sol");
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} spent />, handle());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: addPanelCopy.undo.actionAria("Sol Ring") }));
  });

  it("leaves focus alone when the receipt only remounts (no press spent it)", () => {
    draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} spent />, handle());
    expect(document.activeElement).toBe(document.body);
  });

  it("a refused Undo says the server's own reason on the slot", async () => {
    const undo = vi.fn(async (_id: string, _quiet?: boolean, _op?: string, onRefuse?: (m: string) => void) => {
      onRefuse?.(maybeCopy.error.full);
      return false;
    });
    const deck = draw(<DecklistRow deckId="d1" card={sol} newestAsOf={null} spent />, handle({ undo }), edits({ "o-sol": true }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: addPanelCopy.undo.sentActionAria("Sol Ring") }));
    });
    expect(deck.undo.reportFailure).toHaveBeenCalledWith("o-sol", maybeCopy.error.full, 0);
  });
});

describe("a deck tile's ⋮", () => {
  it("takes the caption's ✕ column, with the same rows", () => {
    draw(<DeckCardTile deckId="d1" card={sol} />, handle());
    expect(screen.queryByRole("button", { name: addPanelCopy.row.removeAria("Sol Ring") })).toBeNull();
    fireEvent.click(trigger("Sol Ring")!);
    expect(menuRows()).toEqual([cardMenuCopy.send, cardMenuCopy.removeFromDeck]);
  });

  it("the tile's slot after a send says where the card went", () => {
    draw(<DeckCardTile deckId="d1" card={sol} spent />, handle(), edits({ "o-sol": true }));
    expect(screen.getByText(maybeCopy.undo.sent("Sol Ring"))).toBeTruthy();
  });
});
