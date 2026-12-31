import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import type { PrintingChoice } from "../../lib/collection/catalog-read";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { AddCardsSheet } from "./add-cards-sheet";
import { ScannerReleaseScope } from "./scanner-release-scope";

const sent = vi.fn();
vi.mock("../../lib/analytics/posthog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/analytics/posthog")>()),
  captureEngagement: (...a: unknown[]) => sent(...a),
}));

const copy = collectionEditCopy.add;
const scan = collectionEditCopy.scan;
const SOL = { oracleId: "11111111-1111-4111-8111-111111111111", name: "Sol Ring", typeLine: "Artifact", imageUri: null };

// Sol Ring as the scanner reads a Secret Lair copy: the server scored that printing best (its own scan index row).
const SOL_MATCHED = { ...SOL, printings: [{ scryfallId: "s2", score: 0.95 }, { scryfallId: "s1", score: 0.6 }] };
const TREASURE = {
  oracleId: "22222222-2222-4222-8222-222222222222", name: "Treasure", typeLine: "Token Artifact", imageUri: null,
  kind: "token" as const, owned: 0, tokenPrintingId: "33333333-3333-4333-8333-333333333333", tokenFinishes: ["nonfoil", "foil"],
};
const added = vi.fn();
const choices = vi.fn();
const search = vi.fn(async (_q: string) => [] as unknown[]);
vi.mock("../../app/collection/edit-actions", () => ({
  searchCollectionCards: (q: string) => search(q),
  searchCollectionTokenNames: async () => [],
  loadPrintingChoices: (...a: unknown[]) => choices(...a),
  addToCollection: (...a: unknown[]) => added(...a),
}));
vi.mock("../../app/decks/assignment-actions", () => ({ assignCopy: vi.fn() }));
vi.mock("../shell/pending-push", () => ({ usePendingPush: () => ({ go: vi.fn() }) }));
// The scanner is its own surface, tested on its own: here it only has to hand the sheet a card, and close.
const outcomes: unknown[] = [];
// Each mount of the scanner takes the next number, so a test can tell a redraw from a fresh start.
const mounts = { n: 0 };
// Which of the sheet's renders asked for the scanner's models, the latest last; none load here.
const readerOn = vi.fn();
vi.mock("./scan/frame-reader", () => ({ useScanReader: (on: boolean) => (readerOn(on), { read: async () => null, ready: false }) }));
vi.mock("./scan/card-scanner", () => ({
  CardScanner: function FakeScanner({ layout, onAdd, onClose, onReview, resting, listed }: { layout: string; onReview: () => void; resting: boolean; onAdd: (g: typeof SOL, m: "fast" | "normal") => Promise<unknown>; onClose: () => void; listed: ReadonlyMap<string, number> }) {
    const [mount] = useState(() => ++mounts.n);
    return (
    <div data-testid="fake-scanner" data-layout={layout} data-mount={mount} data-resting={resting}>
      <span data-testid="tray">{listed.get(SOL.oracleId) ?? 0}</span>
      <button type="button" onClick={() => void onAdd(SOL, "fast").then((o) => outcomes.push(o))}>fast add</button>
      <button type="button" onClick={() => onAdd(SOL, "normal")}>normal add</button>
      <button type="button" onClick={() => void onAdd(SOL_MATCHED, "fast").then((o) => outcomes.push(o))}>fast add matched</button>
      <button type="button" onClick={() => void onAdd(TREASURE, "fast")}>add token</button>
      <button type="button" onClick={onClose}>close scanner</button>
      <button type="button" onClick={onReview}>review the list</button>
    </div>
    );
  },
}));

const printing = (over: Partial<PrintingChoice> = {}): PrintingChoice => ({
  scryfallId: "s1", setCode: "c21", setName: "Commander 2021", collectorNumber: "263", releasedAt: "2021-04-23",
  imageUri: null, flavorName: null, finishes: ["nonfoil"], owned: {}, ...over,
});
const TWO = [printing(), printing({ scryfallId: "s2", setCode: "sld", setName: "Fixture Set Name", collectorNumber: "1512" })];

beforeEach(() => {
  sent.mockReset();
  outcomes.length = 0;
  choices.mockReset().mockResolvedValue(TWO);
  search.mockReset().mockResolvedValue([]);
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("AddCardsSheet holds moments and the tour off while it is open", () => {
  it("counts as over the page, since it locks no scroll (Edit copies: edit-copies-sheet.test)", async () => {
    const { overPageCount } = await import("../../lib/moments/hold");
    const add = render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} />);
    expect(overPageCount().holds).toBe(1);
    add.unmount();
    expect(overPageCount().holds).toBe(0);
  });
});

describe("AddCardsSheet: the Scan press (card-scan PR 3)", () => {
  it("draws no Scan press without the switch", () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} />);
    expect(screen.queryByRole("button", { name: scan.press })).toBeNull();
  });

  it("asks for the scanner's models at the first Scan press, and keeps them while the list is reviewed", () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    expect(readerOn).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    expect(readerOn).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    expect(screen.queryByTestId("fake-scanner")).toBeNull();
    expect(readerOn).toHaveBeenLastCalledWith(true);
  });

  it("opens the scanner, and an Auto add lands on the list at its first printing", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    expect(screen.getByTestId("fake-scanner")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(choices).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    // Two adds of one card at one printing fold into one line of two copies, and nothing asks for a printing.
    await waitFor(() => expect(screen.getByText(copy.summary(1, 2))).toBeTruthy());
    // No scan scores, so nothing is matched: the line takes the first printing loaded.
    expect(screen.getByText("C21 · #263")).toBeTruthy();
    expect(screen.queryByText("SLD · #1512")).toBeNull();
  });

  // Auto is optimistic (Hugh, 2026-10-16): on the list before its printings are read, then kept or taken back.
  it("lists an Auto add at once, before its printings land, and keeps it at the first printing", async () => {
    let land: (v: PrintingChoice[]) => void = () => {};
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>((r) => (land = r)));
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(screen.getByTestId("tray").textContent).toBe("1"));
    await waitFor(() => expect(outcomes).toHaveLength(1));
    // Pending, it asks for nothing: the footer does not call for its printing.
    expect(screen.queryByText(copy.needsPrinting("Sol Ring"))).toBeNull();
    const out = outcomes[0] as { settled: Promise<boolean> };
    expect(out.settled).toBeInstanceOf(Promise);
    land(TWO);
    expect(await out.settled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    await waitFor(() => expect(screen.getByText(copy.summary(1, 1))).toBeTruthy());
    expect(screen.queryByText(copy.needsPrinting("Sol Ring"))).toBeNull();
    expect(screen.getByText("C21 · #263")).toBeTruthy();
    expect(screen.queryByText("SLD · #1512")).toBeNull();
  });

  it("saves a scanned token at the printing the scan matched", async () => {
    added.mockReset().mockResolvedValue({ applied: { id: "e1" } });
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "add token" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    fireEvent.click(await screen.findByRole("button", { name: copy.save(0, 1) }));
    await waitFor(() => expect(added).toHaveBeenCalledTimes(1));
    expect(added.mock.calls[0].slice(1)).toEqual([[], [
      { tokenOracleId: TREASURE.oracleId, quantity: 1, printings: [{ tokenPrintingId: TREASURE.tokenPrintingId, quantity: 1 }] },
    ], true]); // the last argument says the cards came from the scanner, which is what earns the scanning credit
  });

  // Auto skips the printing step, not the scan's match: a recognized Secret Lair copy lands as that printing, never
  // as the newest set's (the full-art basic added as an arbitrary basic, Hugh 2026-10-19).
  it("lands an Auto add at the printing the scan matched, not the first loaded", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add matched" }));
    await waitFor(() => expect(outcomes).toHaveLength(1));
    expect(await (outcomes[0] as { settled: Promise<boolean> }).settled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    expect(await screen.findByText("SLD · #1512")).toBeTruthy();
    expect(screen.queryByText("C21 · #263")).toBeNull();
  });

  it("takes an Auto add back off the list when its printings cannot be read", async () => {
    let land: (v: PrintingChoice[]) => void = () => {};
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>((r) => (land = r)));
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(screen.getByTestId("tray").textContent).toBe("1"));
    await waitFor(() => expect(outcomes).toHaveLength(1));
    land([]);
    expect(await (outcomes[0] as { settled: Promise<boolean> }).settled).toBe(false);
    await waitFor(() => expect(screen.getByTestId("tray").textContent).toBe("0"));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    expect(screen.getByText(copy.nothingYet)).toBeTruthy();
  });

  it("leaves a Normal add's printing to the sheet's own step once the scanner closes", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "normal add" }));
    await waitFor(() => expect(choices).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    await waitFor(() => expect(screen.getByText(copy.needsPrinting("Sol Ring"))).toBeTruthy());
  });

  it("asks for a Normal add's printing only once it has landed, even when Review came first", async () => {
    let land: (v: PrintingChoice[]) => void = () => {};
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>((r) => (land = r)));
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "normal add" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    expect(screen.queryByText(copy.needsPrinting("Sol Ring"))).toBeNull();
    land(TWO);
    await waitFor(() => expect(screen.getByText(copy.needsPrinting("Sol Ring"))).toBeTruthy());
    expect(screen.getByText("Fixture Set Name", { exact: false })).toBeTruthy();
  });

  it("puts nothing on the list when a scanned card's printings could not be read", async () => {
    choices.mockResolvedValueOnce([]);
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(choices).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    expect(screen.getByText(copy.nothingYet)).toBeTruthy();
  });

  it("closes the scanner, not the sheet, on Escape", () => {
    const onClose = vi.fn();
    render(<AddCardsSheet mode="add" onClose={onClose} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByTestId("fake-scanner")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("returns focus to the search when Escape closes the scanner", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    const search = document.querySelector<HTMLInputElement>("input")!;
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    // Focus is inside the scanner, as it is once the scanner opens; Escape unmounts what holds it.
    const inside = screen.getByRole("button", { name: "close scanner" });
    inside.focus();
    expect(document.activeElement).toBe(inside);
    fireEvent.keyDown(inside, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(search));
  });

  it("holds Save while a scanned card's printings are still loading, so the save cannot leave it out", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(choices).toHaveBeenCalledTimes(1));
    let land: (v: PrintingChoice[]) => void = () => {};
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>((r) => (land = r)));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    const save = await screen.findByRole("button", { name: copy.save(1) });
    expect(save).toHaveAttribute("aria-disabled", "true");
    land(TWO);
    await waitFor(() => expect(screen.getByRole("button", { name: copy.save(2) })).not.toHaveAttribute("aria-disabled"));
  });

  it("clears the search when a scanned card lands, so its results never cover the printing step", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    const search = document.querySelector<HTMLInputElement>("input")!;
    fireEvent.change(search, { target: { value: "sol" } });
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "normal add" }));
    await waitFor(() => expect(choices).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    await waitFor(() => expect(screen.getByText(copy.needsPrinting("Sol Ring"))).toBeTruthy());
    expect(document.querySelector<HTMLInputElement>("input")!.value).toBe("");
  });

  it("holds the search while a scanned card is still landing, so a search pick cannot drop it", async () => {
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>(() => {}));
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    await waitFor(() => expect(document.querySelector<HTMLInputElement>("input")!).toHaveAttribute("aria-disabled", "true"));
    expect(document.querySelector<HTMLInputElement>("input")!.readOnly).toBe(true);
    expect(document.querySelector<HTMLInputElement>("input")!.disabled).toBe(false);
  });

  it("says a scanned card could not be added when its printings fail after the scanner closed", async () => {
    let land: (v: PrintingChoice[]) => void = () => {};
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>((r) => (land = r)));
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    land([]);
    expect(await screen.findByRole("alert")).toHaveTextContent(copy.printingsFailed);
  });

  it("keeps a scanned card that lands while a search pick is still loading its printings", async () => {
    const STONE = { oracleId: "22222222-2222-4222-8222-222222222222", name: "Mind Stone", imageUri: null, typeLine: "Artifact" };
    search.mockResolvedValue([STONE]);
    let landPick: (v: PrintingChoice[]) => void = () => {};
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>((r) => (landPick = r)));
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.change(document.querySelector("input")!, { target: { value: "mind" } });
    const result = await screen.findByRole("option", { name: /Mind Stone/ });
    // On the desktop the scanner stands in for the search box and the results below stay pressable.
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(result);
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    await waitFor(() => expect(screen.getByText(copy.summary(1, 1))).toBeTruthy());
    landPick([printing({ scryfallId: "m1", setCode: "wwk", collectorNumber: "133" })]);
    // Both are on the list: the pick did not write over the scanned card it never saw.
    await waitFor(() => expect(screen.getByText(copy.summary(2, 2))).toBeTruthy());
  });

  it("closes the scanner when Save starts, so the receipt is the sheet's own state", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    // The desktop's Save stays pressable beside its open scanner.
    fireEvent.click(await screen.findByRole("button", { name: copy.save(1) }));
    await waitFor(() => expect(screen.queryByTestId("fake-scanner")).toBeNull());
  });

  it("asks before closing while a scanned card is still on its way to the list", async () => {
    choices.mockReturnValueOnce(new Promise<PrintingChoice[]>(() => {}));
    const onClose = vi.fn();
    render(<AddCardsSheet mode="add" onClose={onClose} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "close scanner" }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("AddCardsSheet: the scanner across the 768px line", () => {
  let wide = false;
  const listeners = new Set<() => void>();
  const original = window.matchMedia;
  beforeEach(() => {
    wide = false;
    listeners.clear();
    window.matchMedia = ((query: string) => ({
      get matches() {
        return wide;
      },
      media: query, onchange: null, dispatchEvent: () => false, addListener: () => {}, removeListener: () => {},
      addEventListener: (_: string, l: () => void) => listeners.add(l),
      removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = original;
  });
  const turn = (to: boolean) =>
    act(() => {
      wide = to;
      listeners.forEach((l) => l());
    });

  it("keeps the one scanner it opened when a phone turns wide and back", () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    const first = screen.getByTestId("fake-scanner").dataset.mount;
    expect(screen.getByTestId("fake-scanner").dataset.layout).toBe("phone");
    turn(true);
    expect(screen.getByTestId("fake-scanner").dataset.layout).toBe("desk");
    turn(false);
    expect(screen.getByTestId("fake-scanner").dataset.layout).toBe("phone");
    expect(screen.getByTestId("fake-scanner").dataset.mount).toBe(first);
  });

  it("holds the sheet inert under the phone's scanner, and not beside the desktop's", () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    const scanner = screen.getByTestId("fake-scanner");
    expect(scanner.closest("[inert]")).toBeNull();
    expect(screen.getByRole("button", { name: copy.closeAria }).closest("[inert]")).not.toBeNull();
    turn(true);
    expect(scanner.closest("[inert]")).toBeNull();
    expect(screen.getByRole("button", { name: copy.closeAria }).closest("[inert]")).toBeNull();
  });
});

describe("AddCardsSheet: the Review shelf over the phone's camera (scanner release)", () => {
  const PRICED = [printing({ prices: { nonfoil: 150 }, rarity: "uncommon", setIcon: "https://svgs.scryfall.io/sets/c21.svg" })];
  /** A phone's scanner with two copies of Sol Ring at $1.50 on the list, and the shelf up. */
  async function shelf(onClose = vi.fn()) {
    choices.mockResolvedValue(PRICED);
    render(<ScannerReleaseScope on><AddCardsSheet mode="add" onClose={onClose} totalCards={10} scan /></ScannerReleaseScope>);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(outcomes).toHaveLength(2));
    await act(async () => { await Promise.all(outcomes.map((o) => (o as { settled: Promise<boolean> }).settled)); });
    fireEvent.click(screen.getByRole("button", { name: "review the list" }));
    await screen.findByTestId("scan-shelf");
    return onClose;
  }
  const scanner = () => screen.getByTestId("fake-scanner");

  it("slides the list up over the open camera, which rests, with each line's price and the total", async () => {
    await shelf();
    expect(scanner().dataset.resting).toBe("true");
    expect(scanner().closest("[inert]")).not.toBeNull();
    const list = screen.getByTestId("scan-shelf");
    expect(list.closest("[inert]")).toBeNull();
    expect(list.textContent).toContain(`$1.50${copy.each}`);
    expect(list.textContent).toContain("$3.00");
    expect(within(list).getByRole("img", { name: "uncommon" })).toBeTruthy();
    expect(screen.getByText(copy.summary(1, 2))).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.reviewClose }));
  });

  it("goes back to the same scanner from its ✕, the camera above it and Escape, never closing the sheet", async () => {
    const onClose = await shelf();
    const mount = scanner().dataset.mount;
    const ways = [
      () => fireEvent.click(screen.getByRole("button", { name: copy.reviewClose })),
      () => fireEvent.click(screen.getByTestId("scan-shelf-back")),
      () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }),
    ];
    for (const back of ways) {
      back();
      await waitFor(() => expect(screen.queryByTestId("scan-shelf")).toBeNull());
      expect(scanner().dataset.mount).toBe(mount);
      expect(scanner().dataset.resting).toBe("false");
      fireEvent.click(screen.getByRole("button", { name: "review the list" }));
      await screen.findByTestId("scan-shelf");
    }
    expect(onClose).not.toHaveBeenCalled();
  });

  it("holds Clear while a searched card is still on its way to the list", async () => {
    await shelf();
    search.mockResolvedValueOnce([SOL]);
    choices.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.change(screen.getByRole("combobox", { name: copy.searchAria }), { target: { value: "sol ri" } });
    await screen.findAllByRole("option");
    fireEvent.keyDown(screen.getByRole("combobox", { name: copy.searchAria }), { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("button", { name: copy.clear.press }).getAttribute("aria-disabled")).toBe("true"));
    fireEvent.click(screen.getByRole("button", { name: copy.clear.press }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("without the switch, Review closes the scanner onto the list, with no price on it", async () => {
    choices.mockResolvedValue(PRICED);
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    fireEvent.click(screen.getByRole("button", { name: "review the list" }));
    expect(screen.queryByTestId("fake-scanner")).toBeNull();
    await waitFor(() => expect(screen.getByText(copy.summary(1, 1))).toBeTruthy());
    expect(screen.queryByTestId("scan-shelf")).toBeNull();
    expect(screen.getByRole("dialog").textContent).not.toContain("$");
    expect(screen.queryByRole("img", { name: "uncommon" })).toBeNull();
  });

  it("asks before Clear takes every line off, then goes back to the camera", async () => {
    await shelf();
    fireEvent.click(screen.getByRole("button", { name: copy.clear.press }));
    const ask = screen.getByRole("alertdialog");
    expect(ask.textContent).toContain(copy.clear.title(2));
    fireEvent.click(screen.getByRole("button", { name: copy.keep }));
    expect(screen.getByTestId("tray").textContent).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: copy.clear.press }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: copy.clear.press }));
    await waitFor(() => expect(screen.queryByTestId("scan-shelf")).toBeNull());
    expect(screen.getByTestId("tray").textContent).toBe("0");
  });
});

describe("AddCardsSheet: behavior events (analytics PR 2)", () => {
  it("sends card_scan_started on the Scan press and card_scan_added per mode, never a name", async () => {
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.click(screen.getByRole("button", { name: scan.press }));
    expect(sent).toHaveBeenCalledWith("card_scan_started", {});
    fireEvent.click(screen.getByRole("button", { name: "fast add" }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith("card_scan_added", { mode: "fast" }));
    fireEvent.click(screen.getByRole("button", { name: "normal add" }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith("card_scan_added", { mode: "normal" }));
    for (const [, props] of sent.mock.calls) expect(JSON.stringify(props)).not.toMatch(/Sol|1111/);
  });

  it("sends card_manual_added once a searched card lands on the list, and no scan event", async () => {
    search.mockResolvedValueOnce([SOL]);
    render(<AddCardsSheet mode="add" onClose={vi.fn()} totalCards={10} scan />);
    fireEvent.change(screen.getByRole("combobox", { name: copy.searchAria }), { target: { value: "sol ri" } });
    await screen.findAllByRole("option");
    fireEvent.keyDown(screen.getByRole("combobox", { name: copy.searchAria }), { key: "Enter" });
    await waitFor(() => expect(sent).toHaveBeenCalledWith("card_manual_added", {}));
    expect(sent.mock.calls.map((c) => c[0])).toEqual(["card_manual_added"]);
  });
});
