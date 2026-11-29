import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HistoryRow } from "../../db/schema";
import { collectionEditCopy } from "../../lib/copy/collection-edit";

const preview = vi.fn();
const revert = vi.fn();
vi.mock("../../app/collection/history-actions", () => ({
  previewRevert: (...a: unknown[]) => preview(...a),
  revertCollectionEntry: (...a: unknown[]) => revert(...a),
}));

const { RevertConfirm, revertLines } = await import("./revert-confirm");

const st = (q: number) => ({ quantity: q, scryfallId: null, condition: null });
const row = (name: string, before: number | null, after: number | null, set = "lea"): HistoryRow => ({
  oracleId: name, setCode: set, collectorNumber: "1", finish: "nonfoil", name,
  before: before === null ? null : st(before), after: after === null ? null : st(after),
});
const deck = (id: string, name: string) => ({ deckId: id, deckName: name, oracleId: "o", cardName: "Sol Ring", short: 1 });

// The entry added Sol Ring 1 -> 3 and Arcane Signet 0 -> 1. Today Sol Ring is 3 (as left) and the
// signet was already removed (0).
const ENTRY = [row("Sol Ring", 1, 3), row("Arcane Signet", null, 1)];
const matches = { rows: [row("Sol Ring", 3, 1), row("Arcane Signet", 1, null)], entryRows: ENTRY, differs: false, decks: [], expected: { a: 1 } };

function open(onClose = vi.fn(), onReverted = vi.fn()) {
  render(<RevertConfirm entryId="e1" title="Sol Ring and 1 more" when="Oct 9, 14:02" onClose={onClose} onReverted={onReverted} />);
  return { onClose, onReverted };
}

// Find first, then act: a findBy inside act() never resolves. The dialog draws a DISABLED Revert
// while it reads, so a bare findByRole resolves on that button and the click lands on it before
// the preview has committed (ignored, and the test then waits for a result that never comes).
// Wait for it to be enabled, which is the state the press is about.
async function pressRevert() {
  const b = await screen.findByRole("button", { name: "Revert" });
  await waitFor(() => expect(b).toBeEnabled());
  await act(async () => fireEvent.click(b));
}

beforeEach(() => {
  preview.mockReset();
  revert.mockReset();
});

describe("revertLines", () => {
  it("keeps a row the revert has nothing to do on, reading Already back, and says why a moved row moved", () => {
    const lines = revertLines({
      entryRows: ENTRY,
      // Sol Ring is 5 today (the entry left 3): Then 1, Now 5. The signet is not in today's rows.
      rows: [row("Sol Ring", 5, 1)],
    });
    expect(lines).toEqual([
      expect.objectContaining({ name: "Sol Ring", then: 1, now: 5, reason: collectionEditCopy.revert.reasonSince }),
      expect.objectContaining({ name: "Arcane Signet", then: 0, now: 0, reason: collectionEditCopy.revert.reasonBack }),
    ]);
  });

  it("gives no reason to a row that is the exact inverse of the entry", () => {
    expect(revertLines({ entryRows: [row("Sol Ring", 1, 3)], rows: [row("Sol Ring", 3, 1)] })[0].reason).toBeNull();
  });
});

describe("revertLines for a finish or set correction", () => {
  it("draws one line: the row the copies left is not listed beside the row they landed on", () => {
    const left = { ...row("Sol Ring", 2, 0), movedOut: true as const };
    const landed = { ...row("Sol Ring", 0, 2), finish: "foil" as const };
    expect(revertLines({ entryRows: [left, landed], rows: [] })).toHaveLength(1);
  });
});

describe("RevertConfirm for a finish correction", () => {
  it("says which copies move and how, never a zero count", async () => {
    const left = { ...row("Sol Ring", 2, 0), movedOut: true as const };
    const landed = {
      ...row("Sol Ring", 0, 2),
      finish: "nonfoil" as const,
      moved: { from: { setCode: left.setCode, collectorNumber: left.collectorNumber, finish: "foil" }, quantity: 2 },
    };
    preview.mockResolvedValue({ ...matches, rows: [left, landed] });
    open();
    expect(await screen.findByText(collectionEditCopy.revert.ledeMoved("Oct 9, 14:02", 2, "foil", "nonfoil"))).toBeTruthy();
  });
});

describe("RevertConfirm for a Sync (call 7, G3)", () => {
  it("is titled `Revert this sync?` and says the token changes it made stay", async () => {
    preview.mockResolvedValue({ ...matches, syncTokens: 114 });
    render(<RevertConfirm entryId="e1" title="vault.csv" titleShape="sync" when="Oct 9, 14:02" onClose={vi.fn()} onReverted={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: collectionEditCopy.revert.titleSync })).toBeTruthy();
    expect(await screen.findByText("The 114 token changes it made stay.")).toBeTruthy();
    expect(screen.queryByText(/vault\.csv/)).toBeNull();
  });

  it("keeps the partial revert's shipped lede and reasons for a Sync, with the tokens line under them (Y3)", async () => {
    preview.mockResolvedValue({ ...matches, rows: [row("Sol Ring", 5, 3)], differs: true, syncTokens: 1 });
    render(<RevertConfirm entryId="e1" title="vault.csv" titleShape="sync" when="Oct 9, 14:02" onClose={vi.fn()} onReverted={vi.fn()} />);
    expect(await screen.findByText("The 1 token change it made stays.")).toBeTruthy();
    expect(screen.getByText(/Some of these cards have changed since/)).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.revert.reasonSince)).toBeTruthy();
    expect(screen.getByRole("button", { name: collectionEditCopy.revert.confirmPartial })).toBeTruthy();
  });

  it("draws neither for a Replace", async () => {
    preview.mockResolvedValue(matches);
    render(<RevertConfirm entryId="e1" title="box.csv" when="Oct 9, 14:02" onClose={vi.fn()} onReverted={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Revert “box.csv”?" })).toBeTruthy();
    await screen.findByText("Sol Ring");
    expect(screen.queryByText(/token changes? it made/)).toBeNull();
  });
});

describe("revertLines · details", () => {
  it("says a revert that restores only a printing or condition does something, though the counts match", () => {
    const entry = row("Sol Ring", 2, 2);
    entry.before = { quantity: 2, scryfallId: "p1", condition: "NM" };
    entry.after = { quantity: 2, scryfallId: "p2", condition: "NM" };
    const today = row("Sol Ring", 2, 2);
    today.before = { quantity: 2, scryfallId: "p2", condition: "NM" };
    today.after = { quantity: 2, scryfallId: "p1", condition: "NM" };
    expect(revertLines({ entryRows: [entry], rows: [today] })[0].reason).toBe(collectionEditCopy.revert.reasonDetails);
  });
});

describe("RevertConfirm", () => {
  it("says it is checking, then draws the lede and Then and Now for every row the entry changed", async () => {
    preview.mockResolvedValue(matches);
    open();
    expect(screen.getByRole("status").textContent).toMatch(/Checking what this would change/);
    expect(screen.getByRole("button", { name: "Revert" })).toBeDisabled();
    expect(await screen.findByText("From Oct 9, 14:02. Reverting this changes 3 copies.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Revert “Sol Ring and 1 more”?" })).toBeTruthy();
    expect(screen.getByText("Arcane Signet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Revert" })).toBeEnabled();
  });

  it("holds one height from open: the read breathes inside it, and Show all grows the body, never the dialog", async () => {
    const many = Array.from({ length: 12 }, (_, i) => row(`Card ${i}`, 0, 1));
    let land!: (v: unknown) => void;
    preview.mockReturnValue(new Promise((r) => (land = r)));
    open();
    const dialog = screen.getByRole("dialog");
    const heights = () => dialog.className.split(/\s+/).filter((k) => /^(md:)?h-\[/.test(k));
    const height = heights();
    expect(height).toEqual(["h-[88dvh]", "md:h-[min(620px,88dvh)]"]);
    expect(dialog.className).not.toMatch(/overflow-y-auto|max-h-/);
    expect(screen.getByTestId("revert-rows-loading")).toHaveClass("anim-skeleton");
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const body = () => (screen.queryByTestId("revert-rows-loading") ?? screen.getByText("Card 11")).closest(".overflow-y-auto");
    // The title and the column heads stay pinned: the title is above the scroll box, the heads stick in it.
    expect(screen.getByRole("heading").closest(".overflow-y-auto")).toBeNull();
    expect(body()).not.toBeNull();
    expect(body()!.contains(cancel)).toBe(false);

    await act(async () => land({ ...matches, rows: many, entryRows: many }));
    expect(screen.queryByTestId("revert-rows-loading")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Show all/ }));
    expect(screen.getByText("Card 11")).toBeTruthy();
    expect(heights()).toEqual(height);
    expect(body()!.contains(screen.getByText("Card 11"))).toBe(true);
    expect(body()!.contains(screen.getByTestId("revert-columns"))).toBe(true);
    expect(screen.getByTestId("revert-columns").className).toMatch(/\bsticky\b.*-top-\[4px\].*\bbg-\[color:var\(--surface-rail\)\]/);
    expect(body()!.contains(screen.getByRole("button", { name: "Revert" }))).toBe(false);
  });

  it("when today differs it says so, hides no row and offers Revert what's left", async () => {
    preview.mockResolvedValue({ ...matches, differs: true, rows: [row("Sol Ring", 5, 1)] });
    open();
    expect(await screen.findByText(/This does less than the original/)).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.revert.reasonBack)).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.revert.reasonSince)).toBeTruthy();
    expect(screen.getByRole("button", { name: collectionEditCopy.revert.confirmPartial })).toBeTruthy();
  });

  it("offers only Close when there is nothing left to undo", async () => {
    preview.mockResolvedValue({ ...matches, differs: true, rows: [] });
    open();
    expect(await screen.findByText(/Nothing left to revert/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Revert/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("reverts with the preview's expected counts, and a retry after a failure reuses the same action id", async () => {
    preview.mockResolvedValue(matches);
    revert.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce({ reverted: { id: "r1" } });
    const { onReverted } = open();
    await pressRevert();
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't load that|Nothing was changed/);
    expect(onReverted).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Revert" })));
    expect(revert).toHaveBeenCalledTimes(2);
    expect(revert.mock.calls[0][1]).toBe(revert.mock.calls[1][1]);
    expect(revert.mock.calls[0][2]).toEqual({ a: 1 });
    expect(onReverted).toHaveBeenCalledTimes(1);
  });

  it("asks about the decks inside the same dialog, then resends exactly those decks", async () => {
    const decks = [deck("d1", "Atraxa")];
    preview.mockResolvedValue({ ...matches, decks });
    revert.mockResolvedValue({ reverted: { id: "r1" } });
    const { onReverted } = open();
    await pressRevert();
    expect(revert).not.toHaveBeenCalled();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Reverting leaves a deck short" })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmRevert })));
    expect(revert).toHaveBeenCalledWith("e1", expect.any(String), { a: 1 }, decks);
    expect(onReverted).toHaveBeenCalled();
  });

  it("never leaves a deck out of the check: a Shopping purchase reverted from History warns about its own deck too (call B)", async () => {
    // Call B's exclusion is the toast's undo alone, on the deck the copy was bought for. From History
    // the player is not looking at that deck, so both reads go out with no deck to ignore.
    const decks = [deck("d-source", "HD Gishath")];
    preview.mockResolvedValue({ ...matches, decks });
    revert.mockResolvedValue({ reverted: { id: "r1" } });
    open();
    await pressRevert();
    expect(preview.mock.calls[0]).toEqual(["e1"]);
    expect(screen.getByText("HD Gishath", { exact: false })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmRevert })));
    expect(revert.mock.calls[0]).toHaveLength(4);
  });

  it("redraws the warning with a notice and `new` when the decks moved, and writes nothing", async () => {
    preview.mockResolvedValue({ ...matches, decks: [deck("d1", "Atraxa")] });
    revert.mockResolvedValue({ wouldShort: [deck("d1", "Atraxa"), deck("d2", "Korvold")] });
    const { onReverted } = open();
    await pressRevert();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmRevert })));
    expect(screen.getByRole("status").textContent).toMatch(/This changed while you were deciding/);
    expect(screen.getByRole("heading", { name: "Reverting leaves 2 decks short" })).toBeTruthy();
    expect(screen.getAllByText("new")).toHaveLength(1);
    expect(onReverted).not.toHaveBeenCalled();
    // The warning fills the dialog's fixed column, so its own buttons stay pinned: no scroll box holds them.
    expect(screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmRevert }).closest(".overflow-y-auto")).toBeNull();
    // And at its foot however short the list: the action row takes the free space above it.
    expect(screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmRevert }).parentElement!.className).toMatch(/\bmt-auto\b/);
    expect(screen.getByRole("heading", { name: "Reverting leaves 2 decks short" }).parentElement?.parentElement?.className).toMatch(/\*:flex-1/);
  });

  it("leads with what it restores, not 0 copies, when the revert moves no copies", async () => {
    const entry = row("Sol Ring", 2, 2);
    entry.before = { quantity: 2, scryfallId: "p1", condition: null };
    entry.after = { quantity: 2, scryfallId: "p2", condition: null };
    const today = row("Sol Ring", 2, 2);
    today.before = { quantity: 2, scryfallId: "p2", condition: null };
    today.after = { quantity: 2, scryfallId: "p1", condition: null };
    preview.mockResolvedValue({ ...matches, entryRows: [entry], rows: [today] });
    open();
    expect(await screen.findByText("From Oct 9, 14:02. Reverting this restores the printing or condition of 1 card.")).toBeTruthy();
  });

  it("says the answer changed when the first confirm is answered with decks the preview did not name", async () => {
    preview.mockResolvedValue(matches);
    revert.mockResolvedValue({ wouldShort: [deck("d1", "Atraxa")] });
    open();
    await pressRevert();
    expect(await screen.findByText(/This changed while you were deciding/)).toBeTruthy();
    expect(screen.getAllByText("new")).toHaveLength(1);
  });

  it("takes focus into the dialog while the write is in flight", async () => {
    preview.mockResolvedValue(matches);
    revert.mockReturnValue(new Promise(() => {}));
    open();
    await pressRevert();
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });

  it("names a card the catalog dropped and writes nothing", async () => {
    preview.mockResolvedValue(matches);
    revert.mockResolvedValue({ missingCard: ["Sol Ring"] });
    const { onReverted } = open();
    await pressRevert();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/Sol Ring has been removed from the card catalog/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: collectionEditCopy.revert.catalogTitle })).toBeTruthy();
    expect(onReverted).not.toHaveBeenCalled();
  });

  it("reads again with a notice when the collection moved, and cannot confirm the old answer meanwhile", async () => {
    let finish: (v: unknown) => void = () => {};
    preview.mockResolvedValueOnce(matches).mockReturnValueOnce(new Promise((r) => (finish = r)));
    revert.mockResolvedValue({ stale: true });
    open();
    await pressRevert();
    expect(screen.getByRole("button", { name: "Revert" })).toBeDisabled();
    expect(screen.getByText(/This changed while you were deciding/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/Checking what this would change/);
    await act(async () => finish(matches));
    expect(preview).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Revert" })).toBeEnabled();
    expect(screen.getByText(/This changed while you were deciding/)).toBeTruthy();
  });

  it("says an already-undone change is gone, with nothing to confirm", async () => {
    preview.mockResolvedValue({ alreadyReverted: true });
    open();
    expect((await screen.findByRole("alert")).textContent).toMatch(/already been reverted/);
    expect(screen.queryByRole("button", { name: "Revert" })).toBeNull();
  });
});
