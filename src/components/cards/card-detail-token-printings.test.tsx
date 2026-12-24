// A deck's token printing picker (token printings TP2): the card picker, opened from a token row through the
// same press and sheet, offering the printings the player holds and writing the DECK's pick for that token.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { DeckToken, DeckTokensRead } from "../../lib/tokens/read";
import { deckPrintingsCopy } from "../../lib/copy/deck-printings";
import { printingPickerCopy } from "../../lib/copy/collection";
import { bareIds } from "../../test/bare-ids";
vi.mock("../../db", () => ({ db: {} }));
const setCardArtPreference = vi.fn(async () => true);
vi.mock("../../app/collection/actions", () => ({
  setCardArtPreference: (...a: unknown[]) => setCardArtPreference(...(a as [])),
  clearCardArtPreference: vi.fn(async () => {}),
}));
vi.mock("../../app/decks/actions", () => ({ setCardProxied: vi.fn(async () => ({ ok: true })) }));
vi.mock("../../app/decks/printing-actions", () => ({ setDeckPrinting: vi.fn(async () => ({ ok: true })) }));
const setDeckTokenPrinting = vi.fn(async (): Promise<{ ok: boolean }> => ({ ok: true }));
vi.mock("../../app/decks/token-actions", () => ({
  setDeckTokenPrinting: (...a: unknown[]) => setDeckTokenPrinting(...(a as [])),
}));

const { CardDetailProvider, useCardDetail } = await import("./card-detail-provider");
await (await import("./card-detail-provider")).warmCardModal();
const { DeckTokensProvider } = await import("../decks/deck-tokens-context");
const { assembleTokenDetail } = await import("../../lib/tokens/detail");

const TOKEN = { oracleId: "t-1", name: "Soldier", typeLine: "Token Creature — Soldier", colors: ["W"], oracleText: null, layout: "token" };
const PRINTINGS = [
  { scryfallId: "p-a", setCode: "tm21", collectorNumber: "9", imageUri: "https://img/a.jpg", backImageUri: null },
  { scryfallId: "p-b", setCode: "tclb", collectorNumber: "4", imageUri: "https://img/b.jpg", backImageUri: null },
];
const HELD = [{ tokenPrintingId: "p-a", quantity: 2 }, { tokenPrintingId: "p-b", quantity: 1 }];

const row = (over: Partial<DeckToken> = {}): DeckToken => ({
  oracleId: "t-1", name: "Soldier", typeLine: "Token Creature — Soldier", colors: ["W"], power: "1", toughness: "1",
  oracleText: null, makers: [{ oracleId: "m-1", name: "Maker", imageUri: null }], state: "owned", source: "upload",
  joined: false, picture: null, printingPick: null, price: null, ...over,
});

function Open() {
  const { open } = useCardDetail();
  return <button type="button" onClick={() => open("t-1")}>open token</button>;
}

const mount = (tokens: DeckTokensRead | null, held = HELD) => {
  const provider = (
    <CardDetailProvider
      fetchCard={async () => assembleTokenDetail(TOKEN, PRINTINGS, null, null, held)}
      deckId="d1" deckName="Soldiers" deckOracleIds={new Set(["m-1"])} deckPrintingPicks={{}}
    >
      <Open />
    </CardDetailProvider>
  );
  return render(tokens ? <DeckTokensProvider deckId="d1" read={tokens}>{provider}</DeckTokensProvider> : provider);
};
const ok = (t: DeckToken): DeckTokensRead => ({ status: "ok", read: true, tokens: [t], makerCount: 1, newestPriceAsOf: null });

const pickerTriggers = () => screen.queryAllByRole("button", { name: /printings owned/ });

beforeEach(() => {
  setCardArtPreference.mockClear();
  setDeckTokenPrinting.mockReset();
  setDeckTokenPrinting.mockResolvedValue({ ok: true });
});

describe("a deck's token printing picker", () => {
  it("offers the held printings from the deck, and writes the deck's pick for the token", async () => {
    mount(ok(row()));
    await act(async () => { fireEvent.click(screen.getByText("open token")); });
    expect(pickerTriggers().length).toBeGreaterThan(0);
    await act(async () => { fireEvent.click(pickerTriggers()[0]); });
    expect(screen.getAllByText(deckPrintingsCopy.picker.regionIntro(2)).length).toBeGreaterThan(0);
    await act(async () => { fireEvent.click(screen.getAllByRole("radio", { name: /TCLB/ })[0]); });
    expect(setDeckTokenPrinting).toHaveBeenCalledWith("d1", "t-1", { setCode: "TCLB", collectorNumber: "4" });
    expect(setCardArtPreference).not.toHaveBeenCalled();
  });

  it("names the token and the deck on the button, and `For this deck` on the picked tile", async () => {
    mount(ok(row({ printingPick: { setCode: "TCLB", collectorNumber: "4" } })));
    await act(async () => { fireEvent.click(screen.getByText("open token")); });
    const label = pickerTriggers()[0].getAttribute("aria-label");
    expect(label).toContain("Choose which one this deck uses for Soldier.");
    expect(label).not.toContain("represents this card");
    await act(async () => { fireEvent.click(pickerTriggers()[0]); });
    const picked = screen.getAllByRole("radio", { name: /TCLB/ })[0];
    expect(picked.getAttribute("aria-label")).toContain("for this deck");
    expect(picked.textContent).toContain(deckPrintingsCopy.picker.pinned);
    expect(picked.textContent).not.toContain(printingPickerCopy.printing.triggerPicked);
  });

  it("opens on the deck's own pick", async () => {
    mount(ok(row({ printingPick: { setCode: "TCLB", collectorNumber: "4" } })));
    await act(async () => { fireEvent.click(screen.getByText("open token")); });
    await act(async () => { fireEvent.click(pickerTriggers()[0]); });
    expect(screen.getAllByRole("radio", { name: /TCLB/ })[0].getAttribute("aria-checked")).toBe("true");
  });

  it("draws no picker outside the deck's tokens, where nothing could save a token's pick", async () => {
    mount(null);
    await act(async () => { fireEvent.click(screen.getByText("open token")); });
    expect(screen.getAllByText("Soldier").length).toBeGreaterThan(0);
    expect(pickerTriggers()).toHaveLength(0);
  });

  it("draws no picker for one held printing, nothing to choose between", async () => {
    mount(ok(row()), [{ tokenPrintingId: "p-a", quantity: 3 }]);
    await act(async () => { fireEvent.click(screen.getByText("open token")); });
    expect(pickerTriggers()).toHaveLength(0);
  });

  // #3439: the carousel's peek of a neighbor token draws the deck's pick for it, as its own details do,
  // never the held default the card picks alone would leave it on.
  it("draws a neighbor token's peek at the deck's pick", async () => {
    const CLUE = { ...TOKEN, oracleId: "t-2", name: "Clue", typeLine: "Token Artifact — Clue" };
    const CLUE_PRINTINGS = [
      { scryfallId: "c-a", setCode: "tmkm", collectorNumber: "1", imageUri: "https://img/clue-default.jpg", backImageUri: null },
      { scryfallId: "c-b", setCode: "tmid", collectorNumber: "16", imageUri: "https://img/clue-picked.jpg", backImageUri: null },
    ];
    const read = async (id: string) => id === "t-2"
      ? assembleTokenDetail(CLUE, CLUE_PRINTINGS, null, null, [{ tokenPrintingId: "c-a", quantity: 1 }, { tokenPrintingId: "c-b", quantity: 1 }])
      : assembleTokenDetail(TOKEN, PRINTINGS, null, null, HELD);
    const tokens: DeckTokensRead = {
      status: "ok", read: true, makerCount: 1, newestPriceAsOf: null,
      tokens: [row(), row({ oracleId: "t-2", name: "Clue", typeLine: "Token Artifact — Clue", printingPick: { setCode: "TMID", collectorNumber: "16" } })],
    };
    function OpenList() {
      const { open } = useCardDetail();
      return <button type="button" onClick={() => open("t-1", bareIds("t-1", "t-2"))}>open token</button>;
    }
    render(
      <DeckTokensProvider deckId="d1" read={tokens}>
        <CardDetailProvider fetchCard={read} prefetchCard={read} deckId="d1" deckName="Soldiers" deckOracleIds={new Set(["m-1"])} deckPrintingPicks={{}}>
          <OpenList />
        </CardDetailProvider>
      </DeckTokensProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByText("open token")); });
    const peek = () => screen.getAllByTestId("phone-peek-next")[0];
    await waitFor(() => expect(peek().outerHTML).toContain("clue-picked.jpg"));
    expect(peek().outerHTML).not.toContain("clue-default.jpg");
  });
});
