import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowseCard } from "../../lib/collection/browse";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { availabilityCopy } from "../../lib/copy/availability";

vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: vi.fn(async () => true),
  clearCardArtPreference: vi.fn(async () => {}),
}));

// The host is its own module with its own tests; here it only has to be mounted with the right
// card and to hand control back.
const hostProps = vi.fn();
vi.mock("../collection/edit-copies-host", () => ({
  EditCopiesHost: (p: {
    card: { oracleId: string; name: string }; onCover: (covers: boolean) => void; onRedraw: (delta?: number) => void; onGone: () => void; onDone: () => void;
  }) => {
    hostProps(p);
    const { onCover } = p;
    React.useLayoutEffect(() => { onCover(true); }, [onCover]);
    return (
      <div data-testid="host">
        <button onClick={() => { onCover(false); p.onRedraw(); }}>redraw</button>
        <button onClick={() => { onCover(false); p.onRedraw(1); }}>redraw by one</button>
        <button onClick={() => { onCover(false); p.onGone(); }}>gone</button>
        <button onClick={() => { onCover(false); p.onDone(); }}>done</button>
      </div>
    );
  },
}));

const { CardDetailProvider, CardDetailTrigger, useCardDetail } = await import("./card-detail-provider");
const { CollectionEditScope } = await import("./collection-edit-scope");
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("./card-detail-provider")).warmCardModal();

const copy = collectionEditCopy.copies;
const sol = (over: Partial<BrowseCard> = {}): BrowseCard => ({
  oracleId: "o-sol", name: "Sol Ring", typeLine: "Artifact", manaCost: "{1}", cmc: 1, oracleText: null, keywords: [],
  rarity: "uncommon", colorIdentity: [], imageUri: null, printedName: null, quantity: 5, printings: [], setCodes: [],
  primarySetCode: "", preferredPrinting: null, ...over,
});
const free = { owned: 5, hard: 0, soft: 0, free: 5, claims: [] } as unknown as BrowseCard["availability"];

function mount(card: BrowseCard, props: { collectionEdit?: boolean; deckId?: string | null } = {}, { inShell = false } = {}) {
  const fetchCard = vi.fn(async () => card);
  const provider = (
    <CardDetailProvider fetchCard={fetchCard} {...props}>
      <CardDetailTrigger oracleId={card.oracleId} name={card.name}>open</CardDetailTrigger>
    </CardDetailProvider>
  );
  render(inShell ? <CollectionEditScope>{provider}</CollectionEditScope> : provider);
  return fetchCard;
}
async function openCard() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /View details for Sol Ring/ })));
  await screen.findByRole("dialog");
}

afterEach(() => {
  cleanup();
  hostProps.mockClear();
});

describe("the receipt's Edit copies link", () => {
  it("draws on a free card with no claims when /collection asks for it, so the link has a label line to live on", async () => {
    mount(sol({ availability: free }), { collectionEdit: true });
    await openCard();
    expect(screen.getByTestId("edit-copies-link").textContent).toBe(copy.edit);
    expect(screen.getByText(availabilityCopy.collection.detailHeading)).toBeTruthy();
  });

  it("says Add to collection for a card the reader does not own", async () => {
    mount(sol({ quantity: 0, availability: { owned: 0, hard: 0, soft: 0, free: 0, claims: [] } as unknown as BrowseCard["availability"] }), { collectionEdit: true });
    await openCard();
    expect(screen.getByTestId("edit-copies-link").textContent).toBe(copy.addToCollection);
  });

  it("is absent outside the shell (a signed-out page), and a free card keeps NO receipt there", async () => {
    mount(sol({ availability: free }));
    await openCard();
    expect(screen.queryByTestId("edit-copies-link")).toBeNull();
    expect(screen.queryByText(availabilityCopy.collection.detailHeading)).toBeNull();
  });

  it("is absent from a deck page's provider outside the shell", async () => {
    // Outside the shell nothing turns it on: the scope, or the prop, is the only gate.
    mount(sol({ availability: free }), { deckId: "deck-1" });
    await openCard();
    expect(screen.queryByTestId("edit-copies-link")).toBeNull();
  });
});

// Add a card from anywhere, D (READINESS O3): every provider inside the shell draws the link by default.
describe("the link inside the shell", () => {
  const none = { owned: 0, hard: 0, soft: 0, free: 0, claims: [] } as unknown as BrowseCard["availability"];

  it("draws Add to collection on a deck page's card the reader owns none of, with no prop passed", async () => {
    mount(sol({ quantity: 0, availability: none }), { deckId: "deck-1" }, { inShell: true });
    await openCard();
    expect(screen.getByTestId("edit-copies-link").textContent).toBe(copy.addToCollection);
    // The receipt draws with nothing to report, so the link has its label line, and reads `none` under it (D2).
    const receipt = screen.getByTestId("owned-receipt");
    expect(receipt.textContent).toContain(availabilityCopy.collection.detailHeading);
    expect(receipt.textContent).toContain(copy.none);
  });

  it("draws Edit copies on any other surface's card the reader owns", async () => {
    mount(sol({ availability: free }), {}, { inShell: true });
    await openCard();
    expect(screen.getByTestId("edit-copies-link").textContent).toBe(copy.edit);
  });

  it("is off where a provider inside the shell says so", async () => {
    mount(sol({ availability: free }), { collectionEdit: false }, { inShell: true });
    await openCard();
    expect(screen.queryByTestId("edit-copies-link")).toBeNull();
  });

  it("opens the Edit copies host from a deck page, as it does on /collection", async () => {
    mount(sol({ quantity: 0, availability: none }), { deckId: "deck-1" }, { inShell: true });
    await openCard();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    await screen.findByTestId("host");
    expect(hostProps.mock.calls.at(-1)?.[0].card).toMatchObject({ oracleId: "o-sol", name: "Sol Ring" });
  });
});

// The default path keeps the shipped guard: a card stacked over a sheet, or a combo partner, is not the reader's own row.
describe("the link inside the shell, on a card that is not the reader's own row", () => {
  const none = { owned: 0, hard: 0, soft: 0, free: 0, claims: [] } as unknown as BrowseCard["availability"];
  const ring = sol({ quantity: 0, availability: none });
  const signet = sol({
    oracleId: "o-signet", name: "Arcane Signet", quantity: 0, availability: none,
    comboPartners: [{ oracleId: "o-sol", name: "Sol Ring", state: "owned" as const, popularity: 9 }],
  } as Partial<BrowseCard>);
  const fetchCard = vi.fn(async (id: string) => (id === "o-signet" ? signet : ring));

  it("draws none on a combo partner", async () => {
    render(
      <CollectionEditScope>
        <CardDetailProvider fetchCard={fetchCard}>
          <CardDetailTrigger oracleId="o-signet" name="Arcane Signet">signet</CardDetailTrigger>
        </CardDetailProvider>
      </CollectionEditScope>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /View details for Arcane Signet/ })));
    await screen.findByRole("dialog");
    // The card opened from its row draws it.
    expect(screen.getByTestId("edit-copies-link")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Two-card combos/ })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sol Ring" })));
    await screen.findByRole("dialog", { name: /Sol Ring/ });
    expect(screen.queryByTestId("edit-copies-link")).toBeNull();
  });

  it("draws none on a card opened over a sheet, nor on the card held under it", async () => {
    function SheetOver() {
      const { registerSheet } = useCardDetail();
      const [up, setUp] = React.useState(false);
      React.useEffect(() => (up ? registerSheet("Fixture sheet title", undefined, true) : undefined), [up, registerSheet]);
      return <button type="button" onClick={() => setUp(true)}>sheet up</button>;
    }
    render(
      <CollectionEditScope>
        <CardDetailProvider fetchCard={fetchCard}>
          <CardDetailTrigger oracleId="o-signet" name="Arcane Signet">signet</CardDetailTrigger>
          <CardDetailTrigger oracleId="o-sol" name="Sol Ring">ring from the sheet</CardDetailTrigger>
          <SheetOver />
        </CardDetailProvider>
      </CollectionEditScope>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /View details for Arcane Signet/ })));
    await screen.findByRole("dialog");
    expect(screen.getByTestId("edit-copies-link")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByText("sheet up")));
    await act(async () => fireEvent.click(screen.getByText("ring from the sheet")));
    await screen.findByRole("dialog", { name: /Sol Ring/ });
    expect(screen.queryAllByTestId("edit-copies-link")).toHaveLength(0);
  });
});

/** Whether the card's details are up, and under the sheet (inert). */
const details = () => document.querySelector<HTMLElement>('[role="dialog"]');
const covered = () => details()?.closest("[inert]") != null;

describe("pressing it", () => {
  it("opens the host over the card, which stays up under it, covered", async () => {
    mount(sol({ availability: free }), { collectionEdit: true });
    await openCard();
    const before = details();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    expect(screen.getByTestId("host")).toBeTruthy(); // its code came in with the card: nothing to wait for at the press
    expect(details()).toBe(before);
    expect(covered()).toBe(true);
    expect(hostProps.mock.calls.at(-1)?.[0].card).toMatchObject({ oracleId: "o-sol", name: "Sol Ring" });
  });

  it("uncovers the same card when the sheet closes unsaved", async () => {
    const fetchCard = mount(sol({ availability: free }), { collectionEdit: true });
    await openCard();
    const before = details();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    const reads = fetchCard.mock.calls.length;
    await act(async () => fireEvent.click(screen.getByText("done")));
    expect(screen.queryByTestId("host")).toBeNull();
    expect(details()).toBe(before);
    expect(covered()).toBe(false);
    expect(fetchCard.mock.calls.length).toBe(reads);
  });

  it("re-reads the card in place after a save", async () => {
    const fetchCard = mount(sol({ availability: free }), { collectionEdit: true });
    await openCard();
    const before = details();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    const reads = fetchCard.mock.calls.length;
    await act(async () => fireEvent.click(screen.getByText("redraw")));
    await waitFor(() => expect(fetchCard.mock.calls.length).toBeGreaterThan(reads));
    expect(details()).toBe(before);
  });

  it("moves the count at once for an optimistic save, with no read racing the write", async () => {
    const fetchCard = mount(sol({ availability: null }), { collectionEdit: true });
    await openCard();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    const reads = fetchCard.mock.calls.length;
    await act(async () => fireEvent.click(screen.getByText("redraw by one")));
    expect(details()?.textContent).toContain("×6");
    expect(fetchCard.mock.calls.length).toBe(reads);
  });

  it("closes the card with the sheet when its last copy was removed", async () => {
    mount(sol({ availability: free }), { collectionEdit: true });
    await openCard();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    await act(async () => fireEvent.click(screen.getByText("gone")));
    // After the sheet's own history entry is off, not in the same commit.
    await waitFor(() => expect(details()).toBeNull());
  });
});

describe("pressing it again while the first host's save is still out", () => {
  it("mounts a fresh host, which the first one's end does not take down", async () => {
    mount(sol({ availability: free }), { collectionEdit: true });
    await openCard();
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    const first = hostProps.mock.calls.at(-1)?.[0];
    await act(async () => fireEvent.click(screen.getByText("redraw by one")));
    await act(async () => fireEvent.click(screen.getByTestId("edit-copies-link")));
    await act(async () => first.onDone());
    expect(screen.getByTestId("host")).toBeTruthy();
    expect(covered()).toBe(true);
  });
});
