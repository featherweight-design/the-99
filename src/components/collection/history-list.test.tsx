import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HistoryEntry, HistoryListEntry } from "../../lib/collection/history";
import type { HistoryRow } from "../../db/schema";
import { reveal } from "../../lib/ui/reveal";
import { gotItCopy } from "../../lib/copy/i-got-it";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { bandName } from "../decks/deck-box";
import { COLLECTION_SAVED_EVENT } from "./edit-toast-frame";

const loadEntry = vi.fn();
const loadPage = vi.fn();
const previewRevert = vi.fn();
const revertEntry = vi.fn();
// The jump is `reveal`'s; its eased scroll is `reveal`'s own test.
vi.mock("../../lib/ui/reveal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/ui/reveal")>()),
  reveal: vi.fn(),
}));
vi.mock("../../app/collection/history-actions", () => ({
  previewRevert: (...a: unknown[]) => previewRevert(...a),
  revertCollectionEntry: (...a: unknown[]) => revertEntry(...a),
  loadCollectionHistoryEntry: (...a: unknown[]) => loadEntry(...a),
  loadCollectionHistory: (...a: unknown[]) => loadPage(...a),
  loadHistoryLiveFor: vi.fn(async () => ({})),
}));
vi.mock("../cards/change-copy-door", () => ({ ChangeCopyDoor: () => null }));

const { HistoryList, HistoryEntryItem } = await import("./history-list");

// The browser's zone, which the list adopts once hydrated: pinned, so a run on any machine reads the same clock. Locale is node's (en-US).
let browserZone = "UTC";
const realResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
beforeEach(() => {
  browserZone = "UTC";
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (this: Intl.DateTimeFormat) {
    return { ...realResolved.call(this), timeZone: browserZone };
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const NOW = Date.parse("2026-10-09T20:00:00Z");
const entry = (over: Partial<HistoryListEntry>): HistoryListEntry => ({
  id: "e1", seq: 5, createdAt: new Date("2026-10-09T14:02:00Z"), kind: "add", source: null, raised: 1, lowered: 0, rowCount: 1,
  copiesUp: 2, copiesDown: 0, removesOnly: false, correction: null, correctionMove: null, revertsId: null, revertedBy: null, revertsVisible: false, revertedByVisible: false,
  uploadFilename: null, firstName: "Sol Ring", shoppingDeck: null, shoppingCart: false, preconName: null, addedFromDeck: null, cartDecks: null, wentTo: null, ...over,
});
const row = (name: string, before: number | null, after: number | null): HistoryRow => ({
  oracleId: name, setCode: "lea", collectorNumber: "1", finish: "nonfoil", name,
  before: before === null ? null : { quantity: before, scryfallId: null, condition: null },
  after: after === null ? null : { quantity: after, scryfallId: null, condition: null },
});
const detail = (e: HistoryListEntry, rows: HistoryRow[], rowDecks: Record<string, string> = {}, sync: HistoryEntry["sync"] = null): HistoryEntry => ({ ...e, rows, tokens: [], rowDecks, sync });

function draw(entries: HistoryListEntry[], over: Partial<React.ComponentProps<typeof HistoryList>> = {}) {
  return render(
    <HistoryList
      initial={entries}
      nextBefore={null}
      nowMs={NOW}
      reachesBack={new Date("2026-10-01T00:00:00Z")}
      ship={new Date("2026-10-01T00:00:00Z")}
      timeZone="UTC"
      {...over}
    />,
  );
}

beforeEach(() => {
  loadEntry.mockReset();
  loadPage.mockReset();
  revertEntry.mockReset();
});

describe("HistoryList", () => {
  it("draws the day, the kind tag, the title, the figure and the time, and always ends in the foot", () => {
    draw([entry({}), entry({ id: "e2", kind: "upload_replace", uploadFilename: "manabox-oct.csv", copiesUp: 64, copiesDown: 150, rowCount: 412, createdAt: new Date("2026-10-08T21:10:00Z") })]);
    expect(screen.getByRole("heading", { name: bandName("Today · Oct 9") })).toBeTruthy();
    expect(screen.getByRole("heading", { name: bandName("Yesterday · Oct 8") })).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.history.kinds.add)).toBeTruthy();
    expect(screen.getByText("+2 copies across 1 card")).toBeTruthy();
    expect(screen.getByText("+64 · −150 copies across 412 cards")).toBeTruthy();
    expect(screen.getByText("manabox-oct.csv", { exact: false })).toBeTruthy();
    expect(screen.getByText("2:02 PM")).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.history.foot(null))).toBeTruthy();
    expect(screen.queryByText(/have aged out/)).toBeNull();
  });

  it("says changes have aged out only when the player has some past the edge", () => {
    draw([entry({})], { agedOut: true });
    expect(screen.getByText(/Changes from before Oct 1 have aged out/)).toBeTruthy();
  });

  it("draws the empty state dated from the ship date, with the foot under it", () => {
    draw([], { ship: new Date("2026-10-09T00:00:00Z") });
    expect(screen.getByText(collectionEditCopy.history.emptyTitle)).toBeTruthy();
    expect(screen.getByText(/Uploads and edits since Oct 9 show up here/)).toBeTruthy();
    expect(screen.getByText(/History keeps 90 days/)).toBeTruthy();
  });

  it("opens a short entry in place with every row it changed, read once", async () => {
    const e = entry({ rowCount: 2 });
    loadEntry.mockResolvedValue(detail(e, [row("Sol Ring", 1, 3), row("Arcane Signet", null, 1)]));
    draw([e]);
    const open = screen.getByRole("button", { expanded: false });
    await act(async () => fireEvent.click(open));
    expect(await screen.findByText("Arcane Signet")).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
    expect(screen.getByText("+1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { expanded: true }));
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(loadEntry).toHaveBeenCalledTimes(1);
  });

  it("opens a long entry on its first group with chips, 8 rows, then Show more", async () => {
    const e = entry({ kind: "upload_replace", uploadFilename: "big.csv", rowCount: 50 });
    const rows = [...Array.from({ length: 40 }, (_, i) => row(`Gone ${i}`, 2, null)), ...Array.from({ length: 10 }, (_, i) => row(`Fresh ${i}`, null, 1))];
    loadEntry.mockResolvedValue(detail(e, rows));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByRole("tab", { name: "Left · 40" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "New · 10" })).toBeTruthy();
    // The groups swap the row list, so they are a tablist (d9's ruling 2), in a well that scrolls sideways at
    // a phone's width rather than overflowing it, each tab naming the list it shows.
    const groups = screen.getByRole("tablist", { name: collectionEditCopy.history.heading });
    expect(groups.querySelector("[aria-pressed]")).toBeNull();
    expect(groups.className).toContain("overflow-x-auto");
    const left = screen.getByRole("tab", { name: "Left · 40" });
    expect(left).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel").id).toBe(left.getAttribute("aria-controls"));
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(left.id);
    expect(screen.getByRole("tabpanel").querySelectorAll("li")).toHaveLength(8);
    // Its rows are text: the panel is the tab stop that reaches them.
    expect(screen.getByRole("tabpanel").tabIndex).toBe(0);
    expect(screen.getAllByText(/^Gone /)).toHaveLength(8);
    expect(screen.queryByText("Fresh 0")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show 30 more of 32" }));
    expect(screen.getAllByText(/^Gone /)).toHaveLength(38);
    fireEvent.click(screen.getByRole("tab", { name: "New · 10" }));
    expect(screen.getAllByText(/^Fresh /)).toHaveLength(8);
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(screen.getByRole("tab", { name: "New · 10" }).id);
  });

  it("lists a row whose printing changed at the same quantity, instead of dropping it", async () => {
    const e = entry({ rowCount: 1 });
    loadEntry.mockResolvedValue(detail(e, [row("Sol Ring", 2, 2)]));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByText(collectionEditCopy.history.rowDetails)).toBeTruthy();
  });

  it("draws a finish correction as one line tagged Finish changed, with the finish it was and no copies moved", async () => {
    const e = entry({ kind: "edit", source: "details", rowCount: 1, copiesUp: 0, copiesDown: 0, correction: "finish", correctionMove: { quantity: 2, from: "nonfoil", to: "foil" } });
    const gone = { ...row("Sol Ring", 2, null), movedOut: true as const };
    const landed = { ...row("Sol Ring", null, 2), finish: "foil", moved: { from: { setCode: "lea", collectorNumber: "1", finish: "nonfoil" }, quantity: 2 } };
    loadEntry.mockResolvedValue(detail(e, [gone, landed]));
    draw([e]);
    expect(screen.getByText(collectionEditCopy.history.kinds.finishChanged)).toBeTruthy();
    // The count line states what moved, never a zero.
    expect(screen.getByText(collectionEditCopy.history.moved(2, "nonfoil", "foil"))).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByText(collectionEditCopy.history.rowFinishChanged)).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.history.rowWas("nonfoil"))).toBeTruthy();
    expect(screen.getAllByText("Sol Ring").length).toBeGreaterThan(0);
  });

  it("opens a token-only entry on its tokens with the tag after each name, and offers Revert on it", async () => {
    const e = entry({ rowCount: 2, firstName: "Treasure", copiesUp: 3, copiesDown: 0 });
    loadEntry.mockResolvedValue({
      ...detail(e, []),
      tokens: [
        { tokenOracleId: "t1", name: "Treasure", before: null, after: 3 },
        { tokenOracleId: "t2", name: "Goblin", before: 2, after: 0 },
      ],
    });
    draw([e]);
    expect(screen.getByRole("button", { name: "Revert Treasure and 1 more" })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByText("Goblin")).toBeTruthy();
    expect(document.querySelectorAll("[data-history-token] [data-token-tag]")).toHaveLength(2);
    expect(screen.getByText("+3")).toBeTruthy();
    expect(screen.getByText("−2")).toBeTruthy();
    expect(screen.queryByText(collectionEditCopy.history.noRows)).toBeNull();
  });

  it("offers Revert on an entry that is not reverted, and opens the confirmation from it", async () => {
    previewRevert.mockReturnValue(new Promise(() => {}));
    draw([entry({ id: "rv", revertedBy: "x", revertedByVisible: false, firstName: "Mana Crypt", createdAt: new Date("2026-10-09T10:00:00Z") }), entry({})]);
    expect(screen.getAllByRole("button", { name: /^Revert / })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Revert Sol Ring" }));
    expect(await screen.findByRole("dialog", { name: "Revert “Sol Ring”?" })).toBeTruthy();
    expect(previewRevert).toHaveBeenCalledWith("e1");
  });

  it("tags a Sync `Sync upload`, titles it by its file, and leads the opened entry with what it kept above the groups (Y2)", async () => {
    const e = entry({ kind: "upload_sync", uploadFilename: "The Vault 10-14-26.csv", rowCount: 2 });
    loadEntry.mockResolvedValue(detail(e, [row("Swords to Plowshares", 1, 0), row("Esper Sentinel", 1, 2)], {}, { kept: 119, decided: 3, tokens: 114 }));
    draw([e]);
    expect(screen.getByText(collectionEditCopy.history.kinds.uploadSync)).toBeTruthy();
    expect(screen.getByText("The Vault 10-14-26.csv", { exact: false })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    const lead = await screen.findByText("Kept the 119 cards you’d changed in the app. You decided 3. Changed 114 tokens.");
    // Above the rows, never one of them: the kept cards are not the entry's rows.
    const first = screen.getByText("Swords to Plowshares");
    expect(lead.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lead.closest("li")?.querySelectorAll("li")).toHaveLength(2);
  });

  it("leads with no line for a Replace, which stores no sync summary", async () => {
    const e = entry({ kind: "upload_replace", uploadFilename: "manabox.csv" });
    loadEntry.mockResolvedValue(detail(e, [row("Sol Ring", 1, 2)]));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    await screen.findByText("Sol Ring");
    expect(screen.queryByText(/you’d changed in the app/)).toBeNull();
  });

  it.each([
    ["tells the page's head to re-read its totals once a revert commits", { reverted: { id: "r1" } }, 1],
    ["leaves the head alone when the revert is refused", { notFound: true }, 0],
  ])("%s", async (_name, answer, times) => {
    const rows = [row("Sol Ring", 3, 1)];
    previewRevert.mockResolvedValue({ rows, entryRows: [row("Sol Ring", 1, 3)], differs: false, decks: [], expected: {} });
    revertEntry.mockResolvedValue(answer);
    const heard = vi.fn();
    window.addEventListener(COLLECTION_SAVED_EVENT, heard);
    try {
      draw([entry({})]);
      fireEvent.click(screen.getByRole("button", { name: "Revert Sol Ring" }));
      const confirm = await screen.findByRole("button", { name: "Revert" });
      await waitFor(() => expect(confirm).toBeEnabled());
      expect(heard).not.toHaveBeenCalled();
      await act(async () => fireEvent.click(confirm));
      expect(revertEntry).toHaveBeenCalledTimes(1);
      expect(heard).toHaveBeenCalledTimes(times);
    } finally {
      window.removeEventListener(COLLECTION_SAVED_EVENT, heard);
    }
  });

  it("titles a Sync's revert `Revert this sync?`, and a Replace's by its file", async () => {
    previewRevert.mockReturnValue(new Promise(() => {}));
    draw([entry({ kind: "upload_sync", uploadFilename: "vault.csv" }), entry({ id: "e2", kind: "upload_replace", uploadFilename: "box.csv" })]);
    fireEvent.click(screen.getByRole("button", { name: "Revert vault.csv" }));
    expect(await screen.findByRole("dialog", { name: collectionEditCopy.revert.titleSync })).toBeTruthy();
  });

  it("states a zero figure and an explicit empty panel for an entry that moved no copies", async () => {
    const e = entry({ kind: "upload_replace", uploadFilename: "same.csv", copiesUp: 0, copiesDown: 0, rowCount: 0 });
    loadEntry.mockResolvedValue(detail(e, []));
    draw([e]);
    expect(screen.getByText(collectionEditCopy.history.figures(0, 0, 0))).toBeTruthy();
    // Nothing to take back, so no Revert: its confirmation could only say there is nothing left.
    expect(screen.queryByRole("button", { name: /^Revert / })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByText(/This change didn’t move anything/)).toBeTruthy();
  });

  it("opens an empty revert on its own sentence, not a Replace's", async () => {
    const e = entry({ id: "rv0", kind: "revert", revertsId: "gone", revertsVisible: false, firstName: null, rowCount: 0, copiesUp: 0, copiesDown: 0 });
    loadEntry.mockResolvedValue(detail(e, []));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByText(collectionEditCopy.history.noRowsRevert)).toBeTruthy();
    expect(screen.queryByText(collectionEditCopy.history.noRows)).toBeNull();
  });

  it("offers no Revert on a revert that recorded no rows, and still offers it on one that did", () => {
    draw([
      entry({ id: "rv0", kind: "revert", revertsId: "gone", revertsVisible: false, firstName: null, rowCount: 0, copiesUp: 0, copiesDown: 0 }),
      entry({ id: "rv1", kind: "revert", revertsId: "gone2", revertsVisible: false, firstName: null, rowCount: 3, copiesUp: 0, copiesDown: 5, createdAt: new Date("2026-10-09T15:00:00Z") }),
    ]);
    expect(screen.getAllByRole("button", { name: /^Revert / })).toHaveLength(1);
    // The empty one draws words, never a "0 copies across 0 cards" figure; the one with rows keeps its figure.
    expect(screen.getAllByText(collectionEditCopy.history.figures(0, 0, 0))).toHaveLength(1);
    expect(screen.getByText(collectionEditCopy.history.figures(0, 5, 3))).toBeTruthy();
  });

  it("says a failed read changed nothing and reads again on Try again", async () => {
    const e = entry({});
    loadEntry.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(detail(e, [row("Sol Ring", 1, 3)]));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn’t load that/);
    await act(async () => fireEvent.click(within(alert).getByRole("button", { name: collectionEditCopy.history.loadRetry })));
    expect(await screen.findByText("+2")).toBeTruthy();
  });

  it("marks a reverted entry and links to the revert that did it when that is on the page", () => {
    draw([
      entry({ id: "rv", kind: "revert", revertsId: "e1", revertsVisible: true, createdAt: new Date("2026-10-09T15:30:00Z"), firstName: null, rowCount: 1 }),
      entry({ id: "e1", revertedBy: "rv", revertedByVisible: true }),
    ]);
    expect(screen.getAllByText(/Reverted/).length).toBeGreaterThan(0);
    const link = screen.getByRole("link", { name: "by the revert today at 3:30 PM" });
    expect(link.getAttribute("href")).toBe("#entry-rv");
    // The composed line says "Reverted" once: the status, a separator, then the link.
    expect(link.parentElement?.textContent).toBe("Reverted · by the revert today at 3:30 PM");
    expect(screen.getByText("Reverted “Sol Ring”")).toBeTruthy();
  });

  it("tags a Shopping purchase From Shopping and links its deck by the name it has now (§D1)", () => {
    const deck = "7284ff0a-6e76-4dc0-8af5-fc630a403b2b";
    draw([entry({ kind: "edit", source: `shopping:${deck}`, firstName: "Swords to Plowshares", shoppingDeck: { id: deck, name: "HD Gishath" } })]);
    expect(screen.getByText(collectionEditCopy.history.kinds.shopping)).toBeTruthy();
    const link = screen.getByRole("link", { name: "HD Gishath" });
    expect(link.getAttribute("href")).toBe(`/decks/${deck}`);
    expect(link.closest("p")?.textContent).toBe("From HD Gishath’s Shopping list");
    // The link sits beside the disclosure, never inside it: a link in a button is invalid.
    expect(link.closest("button")).toBeNull();
    expect(screen.getByRole("button", { name: "Revert Swords to Plowshares" })).toBeTruthy();
  });

  it("tags a cart purchase From Shopping and links the cart, never one deck", () => {
    draw([entry({ kind: "edit", source: "shopping:cart:d1,d2", firstName: "Sol Ring", shoppingCart: true })]);
    expect(screen.getByText(collectionEditCopy.history.kinds.shopping)).toBeTruthy();
    const link = screen.getByRole("link", { name: gotItCopy.history.fromCart.link });
    expect(link.getAttribute("href")).toBe("/decks/shopping");
    expect(link.closest("p")?.textContent).toBe("From Shopping for all decks");
    expect(link.closest("button")).toBeNull();
  });

  it("names the decks a cart purchase was bought for, linked, with the overflow counted", () => {
    const cartDecks = { named: [{ id: "d1", name: "Gishath" }, { id: "d2", name: "Omnath" }, { id: "d3", name: "Atraxa" }], more: 2, gone: 1 };
    draw([entry({ kind: "edit", source: "shopping:cart:d1,d2,d3", firstName: "Sol Ring", shoppingCart: true, cartDecks })]);
    const p = screen.getByRole("link", { name: gotItCopy.history.fromCart.link }).closest("p")!;
    expect(p.textContent).toBe("From Shopping for all decks. Bought for Gishath, Omnath, Atraxa, 2 more, and a deck you’ve since deleted.");
    expect(screen.getByRole("link", { name: "Omnath" }).getAttribute("href")).toBe("/decks/d2");
  });

  it("says only that a cart purchase's decks are gone when none survive", () => {
    draw([entry({ kind: "edit", source: "shopping:cart:d1,d2", firstName: "Sol Ring", shoppingCart: true, cartDecks: { named: [], more: 0, gone: 2 } })]);
    expect(screen.getByRole("link", { name: gotItCopy.history.fromCart.link }).closest("p")?.textContent)
      .toBe("From Shopping for all decks. Bought for 2 decks you’ve since deleted.");
  });

  it("says where an add's copies went under the entry, linked, and Wanted by for a brew's read", () => {
    const decks = { named: [{ id: "d1", name: "Gishath" }, { id: "d2", name: "Omnath" }], more: 1, gone: 0 };
    draw([
      entry({ id: "w1", wentTo: { decks, soft: false } }),
      entry({ id: "w2", wentTo: { decks: { named: [{ id: "b1", name: "Brew" }], more: 0, gone: 0 }, soft: true } }),
      entry({ id: "w3", wentTo: { decks: { named: [], more: 0, gone: 2 }, soft: false } }),
    ]);
    const first = screen.getByRole("link", { name: "Gishath" }).closest("p")!;
    expect(first.textContent).toBe("Went to Gishath, Omnath, and 1 more.");
    expect(screen.getByRole("link", { name: "Omnath" }).getAttribute("href")).toBe("/decks/d2");
    expect(screen.getByRole("link", { name: "Brew" }).closest("p")?.textContent).toBe("Wanted by Brew.");
    expect(screen.getAllByText((_, n) => n?.tagName === "P" && n.textContent === "Went to 2 decks you’ve since deleted.")).toHaveLength(1);
  });

  it("repeats it on each row of an entry with several, and not on an entry of one", async () => {
    const wentRow = (name: string, deckId: string): HistoryRow => ({ ...row(name, null, 1), wentTo: { decks: [{ deckId, copies: 1 }] } });
    const e = entry({ id: "m1", rowCount: 2, wentTo: { decks: { named: [{ id: "d1", name: "Gishath" }], more: 0, gone: 0 }, soft: false } });
    loadEntry.mockResolvedValue(detail(e, [wentRow("Sol Ring", "d1"), wentRow("Arcane Signet", "gone")], { d1: "Gishath" }));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect(await screen.findByText("Arcane Signet")).toBeTruthy();
    const lines = screen.getAllByText(/^Went to /).map((n) => n.textContent);
    expect(lines).toContain("Went to Gishath.");
    expect(lines).toContain("Went to a deck you’ve since deleted.");
  });

  it("draws no row line for an entry of one row: the entry line already says it", async () => {
    const e = entry({ id: "o1", rowCount: 1, wentTo: { decks: { named: [{ id: "d1", name: "Gishath" }], more: 0, gone: 0 }, soft: false } });
    loadEntry.mockResolvedValue(detail(e, [{ ...row("Sol Ring", null, 1), wentTo: { decks: [{ deckId: "d1", copies: 1 }] } }], { d1: "Gishath" }));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect((await screen.findAllByText("Sol Ring")).length).toBeGreaterThan(0);
    expect(screen.getAllByText((_, n) => n?.tagName === "P" && /^Went to /.test(n.textContent ?? ""))).toHaveLength(1);
    expect([...document.querySelectorAll("li span")].filter((n) => /^Went to /.test(n.textContent ?? ""))).toHaveLength(0);
  });

  it("lets a single row speak when the entry was listed before its placement was kept", async () => {
    const e = entry({ id: "late", rowCount: 1, wentTo: null });
    loadEntry.mockResolvedValue(detail(e, [{ ...row("Sol Ring", null, 1), wentTo: { decks: [{ deckId: "d1", copies: 1 }] } }], { d1: "Gishath" }));
    draw([e]);
    await act(async () => fireEvent.click(screen.getByRole("button", { expanded: false })));
    expect((await screen.findAllByText("Sol Ring")).length).toBeGreaterThan(0);
    expect(screen.getAllByText((_, n) => n?.tagName === "SPAN" && n.textContent === "Went to Gishath.")).toHaveLength(1);
  });

  it("draws Change where N cards go on a multi-card entry and opens it on the last tab, Can move (#2980)", async () => {
    const decks = { named: [{ id: "d1", name: "A" }, { id: "d2", name: "B" }], more: 0, gone: 0 };
    const names = Array.from({ length: 10 }, (_, i) => `Card ${i}`);
    const e = entry({ id: "big", rowCount: 10, wentTo: { decks, soft: false }, multi: { oracleIds: names, capped: false } });
    const rows = names.map((n) => ({ ...row(n, null, 1), wentTo: { decks: [{ deckId: "d1", copies: 1 }] } }));
    loadEntry.mockResolvedValue({ ...detail(e, rows, { d1: "A" }), live: {} });
    const live = Object.fromEntries(names.map((n, i) => [n, { change: i < 2, holders: [], gained: [] }]));
    const onToggle = vi.fn();
    const { rerender } = render(
      <ul>
        <HistoryEntryItem e={e} title="Card 0 and 9 more" isOpen={false} detail={undefined} onToggle={onToggle} onRevert={() => {}} onRetry={() => {}} clock={{ nowMs: NOW, zone: "UTC", locale: "en-US" }} live={live} onWritten={() => {}} />
      </ul>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Change where 2 cards go" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(
      <ul>
        <HistoryEntryItem e={e} title="Card 0 and 9 more" isOpen detail={detail(e, rows, { d1: "A" })} onToggle={onToggle} onRevert={() => {}} onRetry={() => {}} clock={{ nowMs: NOW, zone: "UTC", locale: "en-US" }} live={live} onWritten={() => {}} />
      </ul>,
    );
    expect(screen.getByRole("tab", { name: /Can move/ }).getAttribute("aria-selected")).toBe("true");
    // No choice left: the link and the tab are gone.
    rerender(
      <ul>
        <HistoryEntryItem e={e} title="Card 0 and 9 more" isOpen detail={detail(e, rows, { d1: "A" })} onToggle={onToggle} onRevert={() => {}} onRetry={() => {}} clock={{ nowMs: NOW, zone: "UTC", locale: "en-US" }} live={{}} onWritten={() => {}} />
      </ul>,
    );
    expect(screen.queryByRole("tab", { name: /Can move/ })).toBeNull();
    expect(screen.queryByTestId("history-change-large")).toBeNull();
  });

  it("names a deleted deck without a link and keeps Revert (§D3)", () => {
    draw([entry({ kind: "edit", source: "shopping:x", firstName: "Swords to Plowshares", shoppingDeck: { id: "x", name: null } })]);
    expect(screen.getByText(gotItCopy.history.fromDeleted)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("button", { name: "Revert Swords to Plowshares" })).toBeTruthy();
  });

  it("keeps the two-way link between a Shopping purchase and the undo that reverted it (§D2)", () => {
    draw([
      entry({ id: "rv", kind: "revert", revertsId: "e1", revertsVisible: true, createdAt: new Date("2026-10-09T15:30:00Z"), firstName: null }),
      entry({ id: "e1", kind: "edit", source: "shopping:d1", revertedBy: "rv", revertedByVisible: true, shoppingDeck: { id: "d1", name: "Goblins" } }),
    ]);
    expect(screen.getByRole("link", { name: "by the revert today at 3:30 PM" }).getAttribute("href")).toBe("#entry-rv");
    expect(screen.getByText("Reverted “Sol Ring”")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Goblins" })).toBeTruthy();
    // Reverted, so no Revert control of its own; the revert entry keeps one.
    expect(screen.queryByRole("button", { name: "Revert Sol Ring" })).toBeNull();
  });

  it("draws the deck name unlinked in a specimen drawn without anchors (/about)", () => {
    const e = entry({ kind: "edit", source: "shopping:d1", shoppingDeck: { id: "d1", name: "Goblins" } });
    render(
      <ul>
        <HistoryEntryItem e={e} title="Sol Ring" isOpen={false} detail={undefined} onToggle={() => {}} onRevert={() => {}} onRetry={() => {}} clock={{ nowMs: NOW, zone: "UTC", locale: "en-US" }} anchor={false} />
      </ul>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Goblins")).toBeTruthy();
  });

  it("names a revert whose original has aged out, and draws no link to it", () => {
    draw([entry({ id: "rv", kind: "revert", revertsId: "old", revertsVisible: false, firstName: null })]);
    expect(screen.getByText("Reverted a change from before Oct 1")).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.history.agedNote)).toBeTruthy();
  });

  it("pages older entries in, and keeps the list when the page fails", async () => {
    draw([entry({})], { nextBefore: 5 });
    loadPage.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce({ entries: [entry({ id: "e0", seq: 4, firstName: "Mana Crypt", createdAt: new Date("2026-10-02T10:00:00Z") })], nextBefore: null });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.history.olderEntries })));
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn’t load that/);
    expect(screen.getByText("Sol Ring", { exact: false })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.history.olderEntries })));
    expect(await screen.findByText("Mana Crypt", { exact: false })).toBeTruthy();
    expect(screen.queryByRole("button", { name: collectionEditCopy.history.olderEntries })).toBeNull();
    expect(loadPage).toHaveBeenLastCalledWith(5);
  });

  it("opens and reads the entry named by the link into view on arrival", async () => {
    const e = entry({});
    const scroll = vi.mocked(reveal);
    scroll.mockClear();
    loadEntry.mockResolvedValue(detail(e, [row("Sol Ring", 1, 3)]));
    await act(async () => {
      draw([e], { focusId: "e1" });
    });
    expect(loadEntry).toHaveBeenCalledWith("e1");
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalledWith(document.getElementById("entry-e1"), "center");
    expect(screen.getByRole("button", { expanded: true })).toBeTruthy();
  });
});

// The reader's zone, not the store's (#2986): Wed Nov 18 2026, 2:14 PM MST (21:14Z), America/Denver.
describe("HistoryList in the reader's zone", () => {
  const DEN_NOW = Date.parse("2026-11-18T21:14:00Z");
  const ship = new Date("2026-10-01T00:00:00Z");
  const drawDenver = (entries: HistoryListEntry[], over: Partial<React.ComponentProps<typeof HistoryList>> = {}) => {
    browserZone = "America/Denver";
    return render(<HistoryList initial={entries} nextBefore={null} nowMs={DEN_NOW} reachesBack={ship} ship={ship} timeZone="America/Denver" {...over} />);
  };

  it("files the 11:40 PM entry (06:40Z) under Yesterday, with the clock in Denver", () => {
    drawDenver([entry({ id: "m", createdAt: new Date("2026-11-18T06:40:00Z") })]);
    expect(screen.getByRole("heading", { name: bandName("Yesterday · Nov 17") })).toBeTruthy();
    expect(screen.getByText("11:40 PM")).toBeTruthy();
    // No Today group in any form, heading or plain text.
    expect(screen.queryByText(/Today/)).toBeNull();
  });

  it("reads Just now and N min ago under an hour, and the clock after", () => {
    drawDenver([
      entry({ id: "a", createdAt: new Date("2026-11-18T21:13:40Z") }),
      entry({ id: "b", createdAt: new Date("2026-11-18T21:02:00Z") }),
      entry({ id: "c", createdAt: new Date("2026-11-18T20:13:00Z") }),
    ]);
    expect(screen.getByText(collectionEditCopy.history.justNow)).toBeTruthy();
    expect(screen.getByText("12 min ago")).toBeTruthy();
    expect(screen.getByText("1:13 PM")).toBeTruthy();
  });

  it("draws a <time> with its instant and the full stamp as the title", () => {
    drawDenver([entry({ id: "a", createdAt: new Date("2026-11-18T21:13:00Z") })]);
    const time = document.querySelector("time");
    expect(time?.getAttribute("datetime")).toBe("2026-11-18T21:13:00.000Z");
    expect(time?.getAttribute("title")).toBe("Wednesday, November 18, 2026 at 2:13 PM MST");
  });

  it("says when the revert happened, with its day: by the revert yesterday at 3:15 PM", () => {
    drawDenver([
      entry({ id: "rv", kind: "revert", revertsId: "e1", revertsVisible: true, createdAt: new Date("2026-11-17T22:15:00Z"), firstName: null, rowCount: 1 }),
      entry({ id: "e1", revertedBy: "rv", revertedByVisible: true, createdAt: new Date("2026-11-16T17:00:00Z") }),
    ]);
    expect(screen.getByRole("link", { name: "by the revert yesterday at 3:15 PM" })).toBeTruthy();
  });

  it("dates the foot and the empty state in the reader's day", () => {
    drawDenver([], { ship: new Date("2026-10-09T03:00:00Z") });
    // 03:00Z Oct 9 is 9:00 PM Oct 8 in Denver (MDT).
    expect(screen.getByText(/Uploads and edits since Oct 8 show up here/)).toBeTruthy();
  });

  it("adopts the browser's zone over the cookie's once mounted", () => {
    browserZone = "America/Denver";
    render(<HistoryList initial={[entry({ id: "m", createdAt: new Date("2026-11-18T06:40:00Z") })]} nextBefore={null} nowMs={DEN_NOW} reachesBack={ship} ship={ship} timeZone="Asia/Tokyo" />);
    // Hydrated at once in jsdom: the browser's zone wins over the cookie's.
    expect(screen.getByRole("heading", { name: bandName("Yesterday · Nov 17") })).toBeTruthy();
  });

  it("moves Today to Yesterday at the reader's local midnight, with no entry under an hour old", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    // 11:59:30 PM Nov 18 in Denver (06:59:30Z Nov 19).
    const now = Date.parse("2026-11-19T06:59:30Z");
    vi.setSystemTime(now);
    drawDenver([entry({ id: "a", createdAt: new Date("2026-11-18T20:00:00Z") })], { nowMs: now });
    expect(screen.getByRole("heading", { name: bandName("Today · Nov 18") })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(31_000);
    });
    expect(screen.getByRole("heading", { name: bandName("Yesterday · Nov 18") })).toBeTruthy();
  });

  it("ticks once a minute while an entry is under an hour old", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(DEN_NOW);
    drawDenver([entry({ id: "a", createdAt: new Date("2026-11-18T21:09:00Z") })]);
    expect(screen.getByText("5 min ago")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(60_100);
    });
    expect(screen.getByText("6 min ago")).toBeTruthy();
  });
});
