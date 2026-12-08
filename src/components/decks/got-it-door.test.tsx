// I got it's second way in (plan PR 4, A4 and A11): `Bought this card?` on the receipt of a card a
// Shopping row opened, opening the same confirm, with the card held under it and re-read after a write.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { BrowseCard } from "../../lib/collection/browse";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { availabilityCopy } from "../../lib/copy/availability";
import { gotItCopy } from "../../lib/copy/i-got-it";

vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: vi.fn(async () => true),
  clearCardArtPreference: vi.fn(async () => {}),
}));

type Opts = { onClose: (wrote: boolean) => void };
const gotItOpen = vi.fn<(card: DeckDetailCard, name: string, asOf: Date | null, trigger: HTMLElement, opts?: Opts) => void>();
let undoing: ReadonlySet<string> = new Set();
vi.mock("./got-it", () => ({
  useGotIt: () => ({ deckId: "d1", openFor: null, pending: new Set<string>(), open: gotItOpen, held: new Map(), refused: new Map(), undoing, clearHeld: () => {} }),
}));

const { CardDetailProvider, CardDetailTrigger } = await import("../cards/card-detail-provider");
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
const { GotItDoorRegistration } = await import("./got-it-door");
const { CollectionEditScope } = await import("../cards/collection-edit-scope");

const asOf = new Date("2026-10-10T00:00:00Z");
const browse = (oracleId: string, name: string, owned = 0): BrowseCard => ({
  oracleId, name, typeLine: "Creature", manaCost: null, cmc: 3, oracleText: null, keywords: [], rarity: "rare",
  colorIdentity: [], imageUri: null, printedName: null, quantity: owned, printings: [], setCodes: [], primarySetCode: "",
  preferredPrinting: null,
});
const row = (oracleId: string, name: string, over: Partial<DeckDetailCard> = {}) => ({
  oracleId, name, typeLine: "Creature", cardTypeGroup: "Creatures", role: "creature", cmc: 3, owned: false, quantity: 1, auto: false,
  printedName: null, printedSetCode: null, printedCollectorNumber: null,
  price: { cents: 250, foilCents: null, etchedCents: null, asOf }, ...over,
}) as DeckDetailCard;

const POLY = row("o-poly", "Polyraptor");
const reads: Record<string, BrowseCard> = { "o-poly": browse("o-poly", "Polyraptor"), "o-sol": browse("o-sol", "Sol Ring") };
const fetchCard = vi.fn(async (id: string) => reads[id] ?? null);

function tree(rows: DeckDetailCard[] = [POLY]) {
  return (
    <CardDetailProvider deckPage fetchCard={fetchCard}>
      <GotItDoorRegistration shoppingCards={rows} newestAsOf={asOf} />
      <CardDetailTrigger oracleId="o-poly" name="Polyraptor" door>shop poly</CardDetailTrigger>
      <CardDetailTrigger oracleId="o-poly" name="Polyraptor">all poly</CardDetailTrigger>
      <CardDetailTrigger oracleId="o-sol" name="Sol Ring" door>shop sol</CardDetailTrigger>
    </CardDetailProvider>
  );
}
const draw = () => render(tree());

async function press(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el);
  });
}
const links = () => screen.queryAllByTestId("got-it-details-link");

describe("Bought this card? in card details (A11)", () => {
  it("draws on the receipt of an unowned card a Shopping row opened, with `none` under the label", async () => {
    draw();
    await press(screen.getByText("shop poly"));
    expect(links()).toHaveLength(1);
    expect(links()[0]).toHaveTextContent(gotItCopy.row.detailsLink);
    const receipt = screen.getByTestId("owned-receipt");
    expect(receipt).toHaveTextContent(availabilityCopy.collection.detailHeading);
    expect(receipt).toHaveTextContent("none");
    expect(receipt.contains(links()[0])).toBe(true);
    // Never beside Edit copies: that link is /collection's alone.
    expect(screen.queryByTestId("edit-copies-link")).toBeNull();
  });

  it("is absent from the same card opened from the All tab, and draws no empty receipt there", async () => {
    draw();
    await press(screen.getByText("all poly"));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(links()).toHaveLength(0);
    expect(screen.queryByTestId("owned-receipt")).toBeNull();
  });

  it("is absent from a card the Shopping list does not bill", async () => {
    draw();
    await press(screen.getByText("shop sol"));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(links()).toHaveLength(0);
  });

  it("opens the confirm for the row's card, holds the card under it, and re-reads it after a write", async () => {
    draw();
    await press(screen.getByText("shop poly"));
    const link = links()[0];
    await press(link);
    expect(gotItOpen).toHaveBeenCalledTimes(1);
    const [card, name, at, trigger, opts] = gotItOpen.mock.calls[0];
    expect(card).toBe(POLY);
    expect(name).toBe("Polyraptor");
    expect(at).toBe(asOf);
    expect(trigger).toBe(link);
    // Held under the confirm: the card stays drawn, covered and inert (stacked sheets).
    expect(screen.getByTestId("got-it-details-link").closest("[inert]")).not.toBeNull();
    const before = fetchCard.mock.calls.length;
    reads["o-poly"] = browse("o-poly", "Polyraptor", 1);
    await act(async () => opts!.onClose(true));
    // Back, live, and read again from after the write: none becomes ×1.
    expect(fetchCard.mock.calls.length).toBe(before + 1);
    await waitFor(() => expect(screen.getByTestId("owned-receipt")).toHaveTextContent(/×1$/));
    expect(links()[0].closest("[inert]")).toBeNull();
  });

  it("is not read again when the confirm closes unwritten", async () => {
    reads["o-poly"] = browse("o-poly", "Polyraptor");
    draw();
    await press(screen.getByText("shop poly"));
    gotItOpen.mockClear();
    await press(links()[0]);
    const before = fetchCard.mock.calls.length;
    await act(async () => gotItOpen.mock.calls[0][4]!.onClose(false));
    expect(fetchCard.mock.calls.length).toBe(before);
    expect(links()[0].closest("[inert]")).toBeNull();
  });

  // Round 2: a partial purchase leaves the card buyable with a smaller need. The link must open the
  // confirm on the row as read now, or it presets the need from before the purchase.
  it("opens the confirm on the row as the list reads it now, after a partial purchase", async () => {
    const { rerender } = render(tree([POLY]));
    await press(screen.getByText("shop poly"));
    const after = row("o-poly", "Polyraptor", { quantity: 2 });
    rerender(tree([after]));
    gotItOpen.mockClear();
    await press(links()[0]);
    expect(gotItOpen.mock.calls[0][0]).toBe(after);
  });

  it("returns focus to the link once the card is back", async () => {
    draw();
    await press(screen.getByText("shop poly"));
    gotItOpen.mockClear();
    await press(links()[0]);
    await act(async () => gotItOpen.mock.calls[0][4]!.onClose(false));
    await waitFor(() => expect(document.activeElement).toBe(links()[0]));
  });

  // Round 3: the dialog has no tabIndex, so focusing it did nothing and focus fell to the body.
  it("lands focus on a control in the card's dialog when the purchase took the card off the list", async () => {
    const { rerender } = render(tree([POLY]));
    await press(screen.getByText("shop poly"));
    gotItOpen.mockClear();
    await press(links()[0]);
    rerender(tree([]));
    act(() => gotItOpen.mock.calls[0][4]!.onClose(true));
    // The remounting card's own trap focuses a control on mount; drop that, so what is asserted is
    // where the fallback (which runs on the next frames) puts focus, not where the trap left it.
    (document.activeElement as HTMLElement | null)?.blur();
    await waitFor(() => {
      const el = document.activeElement as HTMLElement;
      expect(el.tagName).toBe("BUTTON");
      expect(el.closest("[role=dialog]")).not.toBeNull();
    });
    expect(links()).toHaveLength(0);
  });

  it("waits, undimmed, while an undo for the card is in flight (A9, pending pattern K1)", async () => {
    undoing = new Set(["o-poly"]);
    draw();
    await press(screen.getByText("shop poly"));
    const link = links()[0];
    // Not the native attribute (focus stays), and no opacity class: it keeps its ink and draws the busy edge.
    expect(link).not.toBeDisabled();
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).toHaveAttribute("aria-busy", "true");
    expect(link.className).not.toMatch(/opacity/);
    expect(link).toHaveTextContent(gotItCopy.receipt.undoing);
    gotItOpen.mockClear();
    fireEvent.click(link);
    expect(gotItOpen).not.toHaveBeenCalled();
    undoing = new Set();
  });
});

// Add a card from anywhere (READINESS O2): inside the shell every card details draws Add to collection, except a card
// a Shopping row opened, which keeps the receipt's one link slot for `Bought this card?` whatever the list bills.
describe("Bought this card? beside Add to collection, inside the shell", () => {
  const drawInShell = () => render(<CollectionEditScope>{tree()}</CollectionEditScope>);
  const edit = () => screen.queryByTestId("edit-copies-link");

  it("keeps Bought this card? on a card a Shopping row opened, and draws no Add to collection beside it", async () => {
    reads["o-poly"] = browse("o-poly", "Polyraptor");
    drawInShell();
    await press(screen.getByText("shop poly"));
    expect(links()).toHaveLength(1);
    expect(links()[0]).toHaveTextContent(gotItCopy.row.detailsLink);
    expect(edit()).toBeNull();
  });

  it("draws Add to collection on the same card opened from the All tab", async () => {
    drawInShell();
    await press(screen.getByText("all poly"));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(links()).toHaveLength(0);
    expect(edit()).toHaveTextContent(collectionEditCopy.copies.addToCollection);
  });

  it("draws no Add to collection on a card a Shopping row opened that the list does not bill (the slot stays Shopping's)", async () => {
    drawInShell();
    await press(screen.getByText("shop sol"));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(links()).toHaveLength(0);
    expect(edit()).toBeNull();
  });

  it("keeps the slot when the purchase takes the card off the list while it is open", async () => {
    reads["o-poly"] = browse("o-poly", "Polyraptor");
    const { rerender } = render(<CollectionEditScope>{tree([POLY])}</CollectionEditScope>);
    await press(screen.getByText("shop poly"));
    expect(links()).toHaveLength(1);
    rerender(<CollectionEditScope>{tree([])}</CollectionEditScope>);
    // Still open, on the same card, and live: what is asserted below is that card's slot, not a closed dialog's.
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Polyraptor");
    expect(dialog.closest("[inert]")).toBeNull();
    expect(links()).toHaveLength(0);
    expect(edit()).toBeNull();
  });
});
