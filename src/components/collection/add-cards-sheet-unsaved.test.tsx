import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { PrintingChoice } from "../../lib/collection/catalog-read";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { AddCardsSheet } from "./add-cards-sheet";
import { UnsavedCardsScope } from "./unsaved-cards-scope";
import { readUnsavedCards } from "../../lib/collection/unsaved-cards";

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
const landed = vi.fn();
const choices = vi.fn();
const search = vi.fn(async (_q: string) => [] as unknown[]);
vi.mock("../../app/collection/edit-actions", () => ({
  searchCollectionCards: (q: string) => search(q),
  searchCollectionTokenNames: async () => [],
  loadPrintingChoices: (...a: unknown[]) => choices(...a),
  addToCollection: (...a: unknown[]) => added(...a),
  collectionSaveLanded: (id: string) => landed(id),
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
  CardScanner: function FakeScanner({ layout, onAdd, onClose, listed }: { layout: string;  onAdd: (g: typeof SOL, m: "fast" | "normal") => Promise<unknown>; onClose: () => void; listed: ReadonlyMap<string, number> }) {
    const [mount] = useState(() => ++mounts.n);
    return (
    <div data-testid="fake-scanner" data-layout={layout} data-mount={mount}>
      <span data-testid="tray">{listed.get(SOL.oracleId) ?? 0}</span>
      <button type="button" onClick={() => void onAdd(SOL, "fast").then((o) => outcomes.push(o))}>fast add</button>
      <button type="button" onClick={() => onAdd(SOL, "normal")}>normal add</button>
      <button type="button" onClick={() => void onAdd(SOL_MATCHED, "fast").then((o) => outcomes.push(o))}>fast add matched</button>
      <button type="button" onClick={() => void onAdd(TREASURE, "fast")}>add token</button>
      <button type="button" onClick={onClose}>close scanner</button>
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
  added.mockReset();
  landed.mockReset().mockResolvedValue(false);
  sent.mockReset();
  outcomes.length = 0;
  choices.mockReset().mockResolvedValue(TWO);
  search.mockReset().mockResolvedValue([]);
});
afterEach(() => {
  document.body.innerHTML = "";
});

const mount = (userId = "u1", onClose = vi.fn()) => {
  const r = render(<UnsavedCardsScope userId={userId}><AddCardsSheet mode="add" scan onClose={onClose} totalCards={10} /></UnsavedCardsScope>);
  return { ...r, onClose };
};
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};
/** Opens the scanner, scans Sol Ring `n` times, and closes the scanner. */
const scanSol = async (n = 1) => {
  await press(scan.press);
  for (let i = 0; i < n; i++) await press("fast add");
  await press("close scanner");
};
/** The app closing and opening again: the sheet goes with no close of its own. */
const reopen = async (userId?: string) => {
  cleanup();
  mount(userId);
  await settle();
};
const leaving = () => {
  const e = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

describe("AddCardsSheet keeps a list that was not saved", () => {
  it("brings the scanned cards back after the app closes, and for that reader alone", async () => {
    mount();
    await settle();
    await scanSol(2);
    expect(screen.getByText(copy.summary(1, 2))).toBeInTheDocument();
    await reopen("u2");
    expect(screen.queryByText(copy.summary(1, 2))).toBeNull();
    await reopen("u1");
    expect(screen.getByText(copy.summary(1, 2))).toBeInTheDocument();
  });

  it("reads a pending scan's printings again when the app closed before they came", async () => {
    choices.mockReturnValueOnce(new Promise(() => {}));
    mount();
    await settle();
    await press(scan.press);
    await press("fast add");
    await reopen();
    expect(choices).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: copy.save(1) })).not.toHaveAttribute("aria-disabled");
  });

  it("keeps a restored scan whose printings cannot be read yet, and reads them again", async () => {
    choices.mockReturnValueOnce(new Promise(() => {})).mockRejectedValueOnce(new Error("offline"));
    mount();
    await settle();
    await press(scan.press);
    await press("fast add");
    cleanup();
    vi.useFakeTimers();
    try {
      mount();
      await act(async () => { await vi.advanceTimersByTimeAsync(10); });
      expect(readUnsavedCards("u1")?.lines).toHaveLength(1);
      await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
      expect(screen.getByRole("button", { name: copy.save(1) })).not.toHaveAttribute("aria-disabled");
    } finally {
      vi.useRealTimers();
    }
  });

  it("forgets the list once it is saved", async () => {
    added.mockResolvedValue({ applied: { id: "e1" } });
    mount();
    await settle();
    await scanSol();
    await press(copy.save(1));
    expect(screen.getByText(copy.savedTitle(1))).toBeInTheDocument();
    expect(readUnsavedCards("u1")).toBeNull();
  });

  it("forgets the list once it is discarded", async () => {
    const { onClose } = mount();
    await settle();
    await scanSol();
    await press(copy.closeAria);
    await press(copy.discard);
    expect(onClose).toHaveBeenCalled();
    expect(readUnsavedCards("u1")).toBeNull();
  });

  it("sends a save whose answer never came again under the same id, asking to check when nobody can say", async () => {
    landed.mockRejectedValue(new Error("offline"));
    added.mockReturnValueOnce(new Promise(() => {})).mockResolvedValue({ applied: { id: "e1" } });
    mount();
    await settle();
    await scanSol();
    await press(copy.save(1));
    await reopen();
    expect(screen.getByText(copy.failed)).toBeInTheDocument();
    await press(copy.retry);
    expect(added).toHaveBeenCalledTimes(2);
    expect(added.mock.calls[1]).toEqual(added.mock.calls[0]);
  });

  it("lets a list go when its save was written after all, and brings it back plainly when it was not", async () => {
    added.mockReturnValue(new Promise(() => {}));
    mount();
    await settle();
    await scanSol();
    await press(copy.save(1));
    await reopen();
    expect(landed).toHaveBeenCalledWith(added.mock.calls[0][0]);
    expect(screen.getByText(copy.summary(1, 1))).toBeInTheDocument();
    expect(screen.queryByText(copy.failed)).toBeNull();
    landed.mockResolvedValue(true);
    await reopen();
    expect(screen.queryByText(copy.summary(1, 1))).toBeNull();
    expect(readUnsavedCards("u1")).toBeNull();
  });

  it("asks to check when a written save's list was changed afterwards", async () => {
    added.mockRejectedValue(new Error("dropped"));
    landed.mockResolvedValue(true);
    mount();
    await settle();
    await scanSol();
    await press(copy.save(1));
    await scanSol();
    await reopen();
    expect(screen.getByText(copy.summary(1, 2))).toBeInTheDocument();
    expect(screen.getByText(copy.failed)).toBeInTheDocument();
  });

  it("warns before the tab closes only when the list could not be kept", async () => {
    mount();
    await settle();
    await scanSol();
    expect(leaving()).toBe(false);
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    await press(scan.press);
    await press("fast add");
    expect(leaving()).toBe(true);
    full.mockRestore();
  });
});
