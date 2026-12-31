import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPortal } from "react-dom";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { CardHolding, PrintingChoice } from "../../lib/collection/catalog-read";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import { COVERED_WITH_MAIN } from "../shell/covered-layer";
import { AddCardsSheet } from "./add-cards-sheet";
import { ScannerReleaseScope } from "./scanner-release-scope";

const c = collectionEditCopy.copies;
const r = collectionEditCopy.remove;
const OID = "11111111-1111-4111-8111-111111111111";
const card = { oracleId: OID, name: "Sol Ring", imageUri: null };

const load = vi.fn();
const edit = vi.fn();
const loadToken = vi.fn();
vi.mock("../../app/collection/edit-actions", () => ({
  loadEditSheet: (...a: unknown[]) => load(...a),
  loadTokenEditSheet: (...a: unknown[]) => loadToken(...a),
  editCollection: (...a: unknown[]) => edit(...a),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.ComponentProps<"a"> & { href: string }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));

const printing = (setCode: string, n: string, over: Partial<PrintingChoice> = {}): PrintingChoice => ({
  scryfallId: `${setCode}-${n}`, setCode, setName: setCode.toUpperCase(), collectorNumber: n, releasedAt: null,
  imageUri: null, flavorName: null, finishes: ["nonfoil", "foil"], owned: {}, ...over,
});
const CHOICES = [printing("c21", "263"), printing("sld", "1512"), printing("cmm", "410"), printing("cmr", "472")];
const held = (setCode: string, n: string, quantity: number, finish: CardHolding["finish"] = "nonfoil"): CardHolding => ({
  setCode, collectorNumber: n, finish, quantity, condition: null,
});
const HELD = [held("c21", "263", 3), held("sld", "1512", 1, "foil"), held("cmm", "410", 1)];
const deck = (id: string, name: string) => ({ deckId: id, deckName: name, oracleId: OID, cardName: "Sol Ring", short: 1 });

async function mount(holdings: CardHolding[] = HELD) {
  load.mockResolvedValue({ choices: CHOICES, holdings });
  const onClose = vi.fn();
  render(<AddCardsSheet mode="edit" card={card} onClose={onClose} />);
  await screen.findByText(/Add another printing/);
  return { onClose };
}
const save = () => screen.getByRole("button", { name: /^(Save|Remove \d+ cop(y|ies)|Try again)$/ });
// Find first, then act: a findBy inside act() never resolves.
async function press(b: HTMLElement) {
  await act(async () => fireEvent.click(b));
}
const fewer = (i: number) => screen.getAllByRole("button", { name: collectionEditCopy.add.fewer })[i];

beforeEach(() => {
  load.mockReset();
  edit.mockReset();
  loadToken.mockReset();
});
afterEach(cleanup);

describe("Edit copies, over the page", () => {
  it("holds moments and the tour off while it is open, since it locks no scroll", async () => {
    const { overPageCount } = await import("../../lib/moments/hold");
    await mount();
    expect(overPageCount().holds).toBe(1);
    cleanup();
    expect(overPageCount().holds).toBe(0);
  });
});

describe("Edit copies, over the window its card was opened from", () => {
  /** A z-50 window as the app draws one: it holds the rest of the page inert while it is up. */
  function Window() {
    return <div ref={useInertWhileOpen(true)} data-testid="window"><div role="dialog" aria-modal="true" aria-label="Window" /></div>;
  }
  const sheet = () => screen.getByRole("dialog", { name: c.sheetTitle, hidden: true });
  const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it("is live and drawn above a window on <body>, which holds <main> inert (How it was built)", async () => {
    render(<><main>page</main>{createPortal(<Window />, document.body)}</>);
    expect(document.querySelector("main")!.closest("[inert]")).not.toBeNull();
    await mount();
    expect(sheet().closest("[inert]")).toBeNull();
    expect(screen.getByTestId("window").closest("[inert]")).not.toBeNull();
    expect(follows(screen.getByTestId("window"), sheet())).toBe(true);
    // It acts on the page, so a navigation's screen makes it inert with <main>.
    expect(sheet().closest(`[${COVERED_WITH_MAIN}]`)).not.toBeNull();
  });

  it("stays in <main>, after a window that is in it too (Precon Upgrade's result)", async () => {
    render(<main><Window /></main>);
    await mount();
    expect(sheet().closest("main")).not.toBeNull();
    expect(sheet().closest("[inert]")).toBeNull();
    expect(sheet().closest(`[${COVERED_WITH_MAIN}]`)).toBeNull();
    expect(follows(screen.getByTestId("window"), sheet())).toBe(true);
  });
});

describe("Edit copies, the foil split (edit-finish S1)", () => {
  it("asks how many on the line of three and keeps the toggle on a line of one and on a lit chip", async () => {
    await mount();
    expect(screen.getAllByRole("button", { name: "Foil: How many are foil?" }).length).toBe(1);
    expect(screen.getAllByRole("button", { name: "Foil" }).length).toBe(2);
    const lit = screen.getAllByRole("button", { name: "Foil" }).find((b) => b.getAttribute("aria-pressed") === "true");
    expect(lit).toBeTruthy();
  });
});

describe("Edit copies, at rest", () => {
  it("draws one line per holding, names the card and its totals, and cannot save with no change", async () => {
    await mount();
    expect(screen.getByText(c.sheetSub("Sol Ring", 5, 3))).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBe(3);
    expect((save() as HTMLButtonElement).disabled).toBe(true);
  });

  it("draws no price and no set symbol with the scanner release on: those are the Add cards list's", async () => {
    load.mockResolvedValue({ choices: CHOICES.map((p) => ({ ...p, rarity: "uncommon", setIcon: "https://svgs.scryfall.io/sets/c21.svg", prices: { nonfoil: 150, foil: 300 } })), holdings: HELD });
    render(<ScannerReleaseScope on><AddCardsSheet mode="edit" card={card} onClose={vi.fn()} /></ScannerReleaseScope>);
    await screen.findByText(/Add another printing/);
    expect(screen.getAllByRole("listitem").length).toBe(3);
    expect(screen.getByRole("dialog").textContent).not.toContain("$");
    expect(screen.queryByRole("img", { name: "uncommon" })).toBeNull();
  });

  it("opens a card the player does not own on the required printing step, titled Add to collection", async () => {
    load.mockResolvedValue({ choices: CHOICES, holdings: [] });
    render(<AddCardsSheet mode="edit" card={card} onClose={vi.fn()} />);
    expect(await screen.findByRole("heading", { name: c.addToCollection })).toBeTruthy();
    expect(screen.getByText(c.sheetSubNone("Sol Ring"))).toBeTruthy();
    expect(screen.getByText(c.newPrintingFirst)).toBeTruthy();
    expect(screen.queryByRole("button", { name: r.action })).toBeNull();
  });

  it("saves a card the player did not own: an empty `seen` list is a valid claim", async () => {
    load.mockResolvedValue({ choices: CHOICES, holdings: [] });
    const onClose = vi.fn();
    render(<AddCardsSheet mode="edit" card={card} onClose={onClose} />);
    fireEvent.click((await screen.findAllByRole("radio"))[0]);
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(save());
    // A save that lowers nothing hands its write to the host and closes at once (3.12): the sheet sends nothing itself.
    expect(edit).not.toHaveBeenCalled();
    const { optimistic } = onClose.mock.calls[0][0];
    await optimistic.send();
    expect(edit.mock.calls[0][3]).toEqual([]);
  });

  it("says so when the holdings cannot be read, and reads again on Try again", async () => {
    load.mockRejectedValueOnce(new Error("x"));
    render(<AddCardsSheet mode="edit" card={card} onClose={vi.fn()} />);
    expect(await screen.findByText(c.loadFailed)).toBeTruthy();
    load.mockResolvedValue({ choices: CHOICES, holdings: HELD });
    await press(screen.getByRole("button", { name: c.retry }));
    expect(await screen.findByText(/Add another printing/)).toBeTruthy();
  });
});

describe("Edit copies, saving", () => {
  it("lowers a line, shows the diff beside Save, and writes ONE edit carrying the count the sheet showed", async () => {
    const { onClose } = await mount();
    fireEvent.click(fewer(0));
    // The line's note and the diff beside Save both read −1.
    expect(screen.getAllByText("−1")).toHaveLength(2);
    edit.mockResolvedValue({ applied: { id: "entry-1" } });
    await press(save());
    expect(edit).toHaveBeenCalledTimes(1);
    expect(edit.mock.calls[0][0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(edit.mock.calls[0][1]).toEqual([
      { oracleId: OID, setCode: "c21", collectorNumber: "263", finish: "nonfoil", quantity: 2, expected: 3 },
    ]);
    expect(onClose).toHaveBeenCalledWith({ saved: { entryId: "entry-1", removed: false, total: 4, copiesRemoved: 5 } });
    // Every holding the sheet drew rides along, so a printing added in another tab answers stale.
    expect(edit.mock.calls[0][3]).toEqual(HELD.map((h) => ({ oracleId: OID, setCode: h.setCode, collectorNumber: h.collectorNumber, finish: h.finish, quantity: h.quantity, condition: h.condition })));
  });

  it("draws Save waiting, label unchanged, while the write is out", async () => {
    await mount();
    let done!: (v: unknown) => void;
    edit.mockReturnValue(new Promise((res) => { done = res; }));
    fireEvent.click(fewer(0));
    await press(save());
    expect(save()).toHaveAttribute("aria-busy", "true");
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(save()).not.toBeDisabled();
    await act(async () => done({ applied: { id: "e" } }));
  });

  it("asks before leaving staged changes behind, and Keep editing returns to them", async () => {
    const { onClose } = await mount();
    fireEvent.click(fewer(0));
    fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.add.closeAria }));
    expect(screen.getByText(c.discardTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: c.keep }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.add.closeAria }));
    fireEvent.click(screen.getByRole("button", { name: c.discard }));
    expect(onClose).toHaveBeenCalledWith({ saved: null });
  });

  it("closes at once when nothing is staged", async () => {
    const { onClose } = await mount();
    fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.add.closeAria }));
    expect(onClose).toHaveBeenCalledWith({ saved: null });
  });

  it("keeps the staged lines and says nothing was saved when the write fails, then retries under the same id", async () => {
    await mount();
    fireEvent.click(fewer(0));
    edit.mockRejectedValueOnce(new Error("offline"));
    await press(save());
    expect((await screen.findByRole("alert")).textContent).toBe(c.failed);
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(screen.getByRole("button", { name: c.retry }));
    expect(edit.mock.calls[1][0]).toBe(edit.mock.calls[0][0]);
  });

  it("reads the card again, saying so, when the collection moved while the sheet was open", async () => {
    await mount();
    fireEvent.click(fewer(0));
    edit.mockResolvedValue({ stale: [{ oracleId: OID, setCode: "c21", collectorNumber: "263", finish: "nonfoil", quantity: 9 }] });
    load.mockResolvedValue({ choices: CHOICES, holdings: [held("c21", "263", 9)] });
    await press(save());
    expect(await screen.findByText(c.stale)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(c.sheetSub("Sol Ring", 9, 1))).toBeTruthy());
  });

  it("is not trapped when the re-read after a stale answer fails: Escape-closing still works", async () => {
    const { onClose } = await mount();
    fireEvent.click(fewer(0));
    edit.mockResolvedValue({ stale: [] });
    load.mockRejectedValue(new Error("offline"));
    await press(save());
    expect(await screen.findByText(c.loadFailed)).toBeTruthy();
    expect((screen.getByRole("button", { name: collectionEditCopy.add.closeAria }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.add.closeAria }));
    fireEvent.click(screen.getByRole("button", { name: c.discard })); // the staged change still asks first
    expect(onClose).toHaveBeenCalledWith({ saved: null });
  });
});

describe("Edit copies, a printing fixed by re-picking", () => {
  it("is one save: the old holding to zero and the new one up, and says 1 printing changed", async () => {
    const { onClose } = await mount();
    const chips = screen.getAllByRole("button", { name: /printing .* Change it/ });
    fireEvent.click(chips[1]); // the foil SLD line
    expect(await screen.findByText(c.fixIntro(CHOICES.length))).toBeTruthy();
    fireEvent.click(await screen.findByRole("radio", { name: /CMR/i }));
    expect(screen.getByText(c.printingChanged(1))).toBeTruthy();
    expect(screen.getByText((_c, el) => el?.tagName === "SPAN" && el.textContent === `${c.was("SLD · #1512")} · ${c.goesWith(1)}` && el.children.length === 2)).toBeTruthy();
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(save());
    expect(onClose).toHaveBeenCalled();
    await onClose.mock.calls[0][0].optimistic.send();
    expect(edit).toHaveBeenCalledTimes(1);
    expect(edit.mock.calls[0][1]).toHaveLength(2);
  });
});

describe("Edit copies, a token's printing", () => {
  const tokenChoice = (n: string) => ({
    scryfallId: `ttrk-${n}`, setCode: "ttrk", setName: "Star Trek Tokens", collectorNumber: n, releasedAt: null, imageUri: null,
    finishes: ["nonfoil", "foil"], owned: 0, ownedFoil: 0,
  });
  const CHOOSE = [tokenChoice("3"), tokenChoice("4"), tokenChoice("5")];
  const token = { oracleId: OID, name: "Klingon Warrior", imageUri: null, kind: "token" as const };
  async function mountToken(holdings: { tokenPrintingId: string; finish: string; quantity: number }[], total: number, foil = 0) {
    loadToken.mockResolvedValue({ choices: CHOOSE, holdings, total, foil });
    const onClose = vi.fn();
    render(<AddCardsSheet mode="edit" card={token} onClose={onClose} />);
    await screen.findByText(/Add another printing/);
    return { onClose };
  }
  const chip = (printing: string) => screen.getByRole("button", { name: collectionEditCopy.add.printingChipAria("Klingon Warrior", printing) });
  async function repick(from: string) {
    fireEvent.click(chip(from));
    expect(await screen.findByText(c.fixIntro(3))).toBeTruthy();
    fireEvent.click((await screen.findAllByRole("radio"))[0]);
  }

  it("names a copy no printing was recorded for, and the total stays", async () => {
    const { onClose } = await mountToken([], 1);
    await repick(c.noPrinting);
    expect(chip("TTRK · #3")).toBeTruthy();
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(save());
    await onClose.mock.calls[0][0].optimistic.send();
    expect(edit.mock.calls[0][5]).toEqual([
      { tokenOracleId: OID, quantity: 1, expected: 1, printings: [{ tokenPrintingId: "ttrk-3", quantity: 1 }] },
    ]);
  });

  it("keeps a copy marked foil as foil", async () => {
    const { onClose } = await mountToken([], 1, 1);
    await repick(c.noPrinting);
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(save());
    await onClose.mock.calls[0][0].optimistic.send();
    expect(edit.mock.calls[0][5]).toEqual([
      { tokenOracleId: OID, quantity: 1, expected: 1, printings: [{ tokenPrintingId: "ttrk-3", finish: "foil", quantity: 1 }], foil: 0 },
    ]);
  });

  it("moves a recorded printing: the old one to zero and the new one up", async () => {
    const { onClose } = await mountToken([{ tokenPrintingId: "ttrk-4", finish: "nonfoil", quantity: 2 }], 2);
    await repick("TTRK · #4");
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(save());
    await onClose.mock.calls[0][0].optimistic.send();
    expect(edit.mock.calls[0][5]).toEqual([
      { tokenOracleId: OID, quantity: 2, expected: 2, printings: [{ tokenPrintingId: "ttrk-4", quantity: 0 }, { tokenPrintingId: "ttrk-3", quantity: 2 }] },
    ]);
  });
});

describe("Edit copies, another printing", () => {
  it("opens the required step with the held printings left out and blocks Save until one is chosen", async () => {
    await mount();
    fireEvent.click(screen.getByText(/Add another printing/));
    expect(screen.getByText(c.newPrinting)).toBeTruthy();
    expect(screen.getByText(c.newPrintingFirst)).toBeTruthy();
    expect((save() as HTMLButtonElement).disabled).toBe(true);
    const tiles = await screen.findAllByRole("radio");
    expect(tiles).toHaveLength(1); // only CMR is not held
    expect(screen.getAllByText(collectionEditCopy.add.announceChoose("Sol Ring", 1)).length).toBeGreaterThan(0); // the filtered count
  });
});

describe("Edit copies, a card whose every printing is held", () => {
  it("offers no Add another printing, since its picker would be empty", async () => {
    load.mockResolvedValue({ choices: [CHOICES[0]], holdings: [held("c21", "263", 1)] });
    render(<AddCardsSheet mode="edit" card={card} onClose={vi.fn()} />);
    const b = (await screen.findByText(/Add another printing/)).closest("button") as HTMLButtonElement;
    expect(b.disabled).toBe(true);
  });
});

describe("Edit copies, removal", () => {
  it("stages every holding at zero, reads Remove N copies and not the accent, and Keep them unstages it", async () => {
    await mount();
    fireEvent.click(screen.getByRole("button", { name: r.action }));
    expect(screen.getByText(r.leaves("Sol Ring"))).toBeTruthy();
    const b = save();
    expect(b.textContent).toBe(r.confirm(5));
    expect(b.className).toContain("elevated");
    fireEvent.click(screen.getByRole("button", { name: r.keep(5) }));
    expect(save().textContent).toBe(c.save);
  });

  it("pairs the keep button with the confirm: one copy reads Remove 1 copy and Keep it", async () => {
    await mount([held("c21", "263", 1)]);
    fireEvent.click(screen.getByRole("button", { name: r.action }));
    expect(save().textContent).toBe(r.confirm(1));
    fireEvent.click(screen.getByRole("button", { name: r.keep(1) }));
    expect(save().textContent).toBe(c.save);
  });

  // jsdom has no layout, so this pins the structure: the note is a sentence on the band above the foot (left-aligned), never
  // between the two buttons, which stay on one no-wrap row with Save at the right. The browser probe proves the row.
  it("puts the removal note on its own band above the foot and keeps Save at the right", async () => {
    await mount([held("c21", "263", 1)]);
    expect(screen.queryByText(r.leaves("Sol Ring"))).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: r.action }));
    const note = screen.getByText(r.leaves("Sol Ring"));
    expect(note.getAttribute("aria-live")).toBe("polite");
    expect(note.className).toContain("text-left");
    const foot = save().parentElement as HTMLElement;
    expect(foot.contains(note)).toBe(false);
    expect(foot.className).toContain("flex-nowrap!");
    expect(save().className).toContain("ml-auto");
  });

  it("says it is the last copy when the lines are taken off one by one, and saves it as a removal", async () => {
    const { onClose } = await mount([held("c21", "263", 1)]);
    fireEvent.click(screen.getByRole("button", { name: collectionEditCopy.add.removeLineAria("Sol Ring") }));
    expect(screen.getByText(c.lastCopy("Sol Ring"))).toBeTruthy();
    edit.mockResolvedValue({ applied: { id: "e" } });
    await press(save());
    expect(onClose).toHaveBeenCalledWith({ saved: { entryId: "e", removed: true, total: 0, copiesRemoved: 1 } });
  });

  it("runs the deck check first: a removal that leaves decks short asks, and Remove anyway resends the SAME id with those decks", async () => {
    const { onClose } = await mount();
    fireEvent.click(screen.getByRole("button", { name: r.action }));
    const decks = [deck("d1", "HD - Kinnan"), deck("d2", "Atraxa Counters")];
    edit.mockResolvedValueOnce({ wouldShort: decks });
    await press(save());
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(collectionEditCopy.shortWarning.titleRemove("Sol Ring", 2))).toBeTruthy();
    expect(within(dialog).getByText("HD - Kinnan")).toBeTruthy();
    edit.mockResolvedValueOnce({ applied: { id: "e" } });
    await press(within(dialog).getByRole("button", { name: collectionEditCopy.shortWarning.confirmRemove }));
    expect(edit.mock.calls[1][0]).toBe(edit.mock.calls[0][0]);
    expect(edit.mock.calls[1][2]).toEqual(decks);
    expect(onClose).toHaveBeenCalled();
  });
});

describe("Edit copies, the deck warning on a lowering", () => {
  it("titles a save, keeps every staged line when cancelled, and redraws saying so when the answer changed", async () => {
    await mount();
    fireEvent.click(fewer(0));
    edit.mockResolvedValueOnce({ wouldShort: [deck("d1", "HD - Kinnan")] });
    await press(save());
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(collectionEditCopy.shortWarning.titleSave(1))).toBeTruthy();
    // Confirming comes back with another deck: the same dialog, redrawn, with a notice and a new tag.
    edit.mockResolvedValueOnce({ wouldShort: [deck("d1", "HD - Kinnan"), deck("d2", "Meren Value")] });
    await press(within(dialog).getByRole("button", { name: collectionEditCopy.shortWarning.confirmSave }));
    const again = await screen.findByRole("alertdialog");
    expect(within(again).getByText(collectionEditCopy.shortWarning.changed)).toBeTruthy();
    expect(within(again).getByText(collectionEditCopy.shortWarning.newTag)).toBeTruthy();
    await press(within(again).getByRole("button", { name: collectionEditCopy.shortWarning.cancel }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getAllByText("−1")).toHaveLength(2);
  });
});

describe("Edit copies: the removal's scroll", () => {
  it("opens the removal list at its top, and Keep returns the lines to where they were", async () => {
    await mount();
    const box = screen.getByRole("dialog").querySelector<HTMLElement>(".overflow-y-auto")!;
    box.scrollTop = 220;
    fireEvent.scroll(box);
    await press(screen.getByRole("button", { name: r.action }));
    expect(box.scrollTop).toBe(0);
    await press(screen.getByRole("button", { name: r.keep(5) }));
    expect(box.scrollTop).toBe(220);
  });
});
