// The shell's half of a deck row's ⋮ Send to Maybeboard (Maybeboard addendum-move N3, READINESS items 2, 3, 9): the
// slot it spends is recorded as a send, announced as one, and a refused send drops the slot without the shell's remove
// toast (the row draws the reason under itself). Follows `builder-shell-tokens.test.tsx`.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeckDetail } from "../../lib/decks/read";
import { recommendedMix } from "../../lib/decks/mix";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { maybeCopy } from "../../lib/copy/maybe";
import { DECK_REMOVE_FALLBACK_MESSAGE } from "../../lib/decks/mutation-result";

vi.mock("../../app/decks/actions", () => ({
  createDeck: vi.fn(),
  getDeckSuggestions: vi.fn(async () => ({ suggestions: [], degraded: false })),
  addCardToDeck: vi.fn(),
  removeCardFromDeck: vi.fn(),
  deleteDeck: vi.fn(),
  renameDeck: vi.fn(),
}));
vi.mock("../../app/decks/token-actions", () => ({ setTokenHeld: vi.fn(), setTokenJoined: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../lib/notices/actions", () => ({ peekNotices: vi.fn(async () => null), openNotices: vi.fn(async () => null) }));

const { BuilderShell } = await import("./builder-shell");
const { CardDetailProvider } = await import("../cards/card-detail-provider");
const { DeckMaybeCtx } = await import("./deck-maybe-handle");
const { cardMenuCopy } = await import("../../lib/copy/maybe");

type Handle = NonNullable<import("./deck-maybe-handle").DeckMaybeValue>;

const commander = {
  oracleId: "aang", name: "Avatar Aang", colorIdentity: ["W", "U", "R", "G"],
  manaCost: "{W}{U}{B}{R}{G}", typeLine: "Legendary Creature — Human Avatar", oracleText: null, imageUri: null,
};
const DECK = {
  id: "deck-1", name: "Aang", createdAt: new Date("2026-01-01"), commander, partner: null,
  cards: [{ oracleId: "sol-ring", name: "Sol Ring", quantity: 1, typeLine: "Artifact", cardTypeGroup: "Artifacts", role: "other", owned: false }],
  built: 1, ownedCount: 0, toBuyCount: 1, total: 1, unresolvedRows: [],
} as unknown as DeckDetail;

function handle(answer: boolean): Handle {
  return {
    deckId: "deck-1", cards: [], spent: new Map(), add: vi.fn(), remove: vi.fn(), unpark: vi.fn(), restore: vi.fn(),
    undo: vi.fn(async () => true), park: vi.fn(), out: vi.fn(() => async () => answer), outRefusal: () => null,
    clearOutRefusal: vi.fn(), send: vi.fn(), sendAll: vi.fn(), holds: () => false,
  };
}

// The server's revalidated deck, once the send landed: the card has left the 99.
const SENT = { ...DECK, cards: [], built: 0, total: 0, toBuyCount: 0 } as unknown as DeckDetail;

const tree = (maybe: Handle, deck: DeckDetail) => (
  <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null) as never}>
    <DeckMaybeCtx.Provider value={maybe}>
      <BuilderShell mix={recommendedMix(null, false)} deck={deck} suggestions={[]} degraded={false} firstRun={false}
        commanderIdentity={["W", "U", "R", "G"]} arrivedFromImport={false} newestAsOf={null} />
    </DeckMaybeCtx.Provider>
  </CardDetailProvider>
);
const draw = (maybe: Handle) => {
  const view = render(tree(maybe, DECK));
  return { revalidate: () => view.rerender(tree(maybe, SENT)) };
};

async function send() {
  fireEvent.click(screen.getByRole("button", { name: cardMenuCopy.trigger("Sol Ring") }));
  await act(async () => {
    fireEvent.click(document.querySelector('[data-card-menu-row="send"]')!);
  });
}

afterEach(cleanup);

describe("BuilderShell: a deck row's ⋮ Send to Maybeboard", () => {
  it("spends the row as a send: the slot says where the card went, and the announcement says so too", async () => {
    const maybe = handle(true);
    const { revalidate } = draw(maybe);
    await send();
    revalidate();
    expect(screen.getByText(maybeCopy.undo.sent("Sol Ring"))).toBeTruthy();
    expect(screen.queryByText(addPanelCopy.undo.removed("Sol Ring"))).toBeNull();
    expect(document.body.textContent).toContain(addPanelCopy.undo.announceSent("Sol Ring", 0, 99).split(" · ")[0] + " · ");
    expect(document.body.textContent).not.toContain("Sol Ring removed · ");
  });

  it("a refused send drops the slot without the shell's remove toast", async () => {
    draw(handle(false));
    await send();
    expect(screen.queryByText(maybeCopy.undo.sent("Sol Ring"))).toBeNull();
    expect(screen.queryByText(DECK_REMOVE_FALLBACK_MESSAGE)).toBeNull();
    expect(screen.getByRole("button", { name: cardMenuCopy.trigger("Sol Ring") })).toBeTruthy();
  });
});
