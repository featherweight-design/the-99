// A card that arrives while a finger is on the details is held and painted at the lift: painted mid-drag it remounts
// the details, which are keyed by card, and the drag's listeners go with them (`probe:carousel-pace`, rapid swipes).
// Paging counts from the card being read, so a second page inside a read moves on rather than asking again.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowseCard } from "../../lib/collection/browse";
import { cardCarouselCopy } from "../../lib/copy/card-carousel";
import { bareIds } from "../../test/bare-ids";
const drag = vi.hoisted(() => ({ live: false, free: new Set<() => void>() }));
vi.mock("./card-sheet-gesture", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./card-sheet-gesture")>()),
  cardDragLive: () => drag.live,
  onCardDragFree: (f: () => void) => {
    drag.free.add(f);
    return () => { drag.free.delete(f); };
  },
}));
vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: vi.fn(async () => true),
  clearCardArtPreference: vi.fn(async () => {}),
}));

const { CardDetailProvider, CardDetailTrigger, cardDetailCopy } = await import("./card-detail-provider");
await (await import("./card-detail-provider")).warmCardModal();

const card = (oracleId: string, name: string): BrowseCard => ({
  oracleId, name, typeLine: "Artifact", manaCost: "{2}", cmc: 2, oracleText: null, keywords: [], rarity: "common",
  colorIdentity: [], imageUri: null, printedName: null, quantity: 0, printings: [], setCodes: [], primarySetCode: "",
  preferredPrinting: null,
});
const CARDS: Record<string, BrowseCard> = {
  "o-a": card("o-a", "Arcane Signet"),
  "o-b": card("o-b", "Sol Ring"),
  "o-c": card("o-c", "Mind Stone"),
};
const IDS = Object.keys(CARDS);

function deferredFetch() {
  const waiting = new Map<string, (c: BrowseCard) => void>();
  const fetchCard = vi.fn((id: string) => new Promise<BrowseCard | null>((resolve) => { waiting.set(id, resolve); }));
  const answer = async (id: string) => {
    await waitFor(() => expect(waiting.has(id)).toBe(true));
    await act(async () => { waiting.get(id)!(CARDS[id]); waiting.delete(id); });
  };
  return { fetchCard, answer };
}

function next(): HTMLElement {
  const found = screen.getAllByRole("button", { name: cardCarouselCopy.nextAria }).filter((el) => !el.closest('[data-testid="card-band"]'));
  return found[0];
}
const shown = () => screen.getByRole("dialog");
const freeDrag = () => act(() => { drag.live = false; for (const f of [...drag.free]) f(); });

async function openFirst(fetchCard: (id: string) => Promise<BrowseCard | null>, answer: (id: string) => Promise<void>) {
  render(
    <CardDetailProvider fetchCard={fetchCard}>
      <CardDetailTrigger oracleId="o-a" name="Arcane Signet" siblings={bareIds(...IDS)}>Arcane Signet</CardDetailTrigger>
    </CardDetailProvider>,
  );
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: cardDetailCopy.triggerAria("Arcane Signet") })); });
  await answer("o-a");
  await waitFor(() => expect(shown()).toHaveAccessibleName("Arcane Signet"));
}

afterEach(() => { drag.live = false; });

describe("CardDetailProvider under a live drag", () => {
  it("holds a page's read that lands mid-drag, and paints it at the lift", async () => {
    const { fetchCard, answer } = deferredFetch();
    await openFirst(fetchCard, answer);
    await act(async () => { fireEvent.click(next()); });
    drag.live = true;
    await answer("o-b");
    expect(shown()).toHaveAccessibleName("Arcane Signet");
    freeDrag();
    await waitFor(() => expect(shown()).toHaveAccessibleName("Sol Ring"));
  });

  it("holds a cached card asked for mid-drag the same way", async () => {
    const { fetchCard, answer } = deferredFetch();
    await openFirst(fetchCard, answer);
    await act(async () => { fireEvent.click(next()); });
    await answer("o-b");
    await waitFor(() => expect(shown()).toHaveAccessibleName("Sol Ring"));
    // Back onto Arcane Signet, already cached, with a finger down.
    drag.live = true;
    const prev = screen.getAllByRole("button", { name: cardCarouselCopy.prevAria }).filter((el) => !el.closest('[data-testid="card-band"]'))[0];
    await act(async () => { fireEvent.click(prev); });
    expect(shown()).toHaveAccessibleName("Sol Ring");
    freeDrag();
    await waitFor(() => expect(shown()).toHaveAccessibleName("Arcane Signet"));
  });

  it("drops a held card a newer read has overtaken", async () => {
    const { fetchCard, answer } = deferredFetch();
    await openFirst(fetchCard, answer);
    await act(async () => { fireEvent.click(next()); });
    drag.live = true;
    await answer("o-b");
    // A second page, asked before the lift, overtakes the held Sol Ring.
    await act(async () => { fireEvent.click(next()); });
    freeDrag();
    expect(shown()).toHaveAccessibleName("Arcane Signet");
    await answer("o-c");
    await waitFor(() => expect(shown()).toHaveAccessibleName("Mind Stone"));
  });

  it("pages on from the card being read, so two quick pages land two cards on", async () => {
    const { fetchCard, answer } = deferredFetch();
    await openFirst(fetchCard, answer);
    await act(async () => { fireEvent.click(next()); });
    // Sol Ring's read is still out: the second page asks for Mind Stone, not Sol Ring again.
    await act(async () => { fireEvent.click(next()); });
    await waitFor(() => expect(fetchCard.mock.calls.map((c) => c[0])).toContain("o-c"));
  });
});
