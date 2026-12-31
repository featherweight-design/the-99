// ImportEntry — the five states this surface can actually reach: 1 (entry),
// 3 (parsing), 8 (file too large), 9 (nothing matched), 10 (nothing parsed).
// The Archidekt link tab, on only behind its switch, is at the end. Moxfield's hosts
// answer 403 behind bot protection (#191), so its links are named and refused.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DECK_IMPORT_FILE_MAX_BYTES } from "../../lib/upload-limits";
import { deckImportCopy } from "../../lib/copy/deck-import";

const importDeck = vi.fn();
const push = vi.fn();

// Records every code-started navigation the component starts through `usePendingPush`, which is
// what hands it to the navigation-pending provider (the plan's PR 3). The push still reaches the
// router mock, so the cases that assert it are unchanged.
const pushed = vi.hoisted(() => [] as string[]);
vi.mock("../shell/pending-push", async () => {
  const { useRouter } = await import("next/navigation");
  return {
    usePendingPush: () => {
      const router = useRouter();
      return { go: (href: string) => { pushed.push(href); router.push(href); } };
    },
  };
});

vi.mock("../../app/decks/import-actions", () => ({ importDeck }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const { ImportEntry } = await import("./import-entry");

const pasteBox = () => screen.getByLabelText(deckImportCopy.entry.pasteLabel);
const nameBox = () => screen.getByLabelText(deckImportCopy.commander.nameLabel);

function fillPaste(text = "1 Sol Ring\n1 Cultivate") {
  fireEvent.change(pasteBox(), { target: { value: text } });
  fireEvent.change(nameBox(), { target: { value: "Borrowed deck" } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: /^Import \d+ cards$/ }));
}

function pickFile(file: File) {
  fireEvent.click(screen.getByRole("tab", { name: /Upload a file/ }));
  const input = screen.getByLabelText(deckImportCopy.entry.fileLabel, { selector: "input" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  fireEvent.change(input);
}

/** The mode tablist (d9's ruling 2, 2026-10-15): tabs, never aria-pressed, each linked to the panel it shows. */
function expectModeTabs(label: string) {
  const list = screen.getByRole("tablist", { name: label });
  expect(list.querySelector("[aria-pressed]")).toBeNull();
  const [paste, file] = screen.getAllByRole("tab");
  expect(paste).toHaveAttribute("aria-selected", "true");
  const panel = screen.getByRole("tabpanel");
  const pasteId = panel.id;
  expect(paste.getAttribute("aria-controls")).toBe(pasteId);
  expect(panel.getAttribute("aria-labelledby")).toBe(paste.id);
  fireEvent.click(file);
  expect(file).toHaveAttribute("aria-selected", "true");
  const filePanel = screen.getByRole("tabpanel");
  expect(file.getAttribute("aria-controls")).toBe(filePanel.id);
  expect(filePanel.getAttribute("aria-labelledby")).toBe(file.id);
  expect(filePanel.id).not.toBe(pasteId);
}

beforeEach(() => {
  vi.clearAllMocks();
  importDeck.mockResolvedValue({
    ok: true, deckId: "deck-1", unresolvedCount: 0, notes: [], printingsKept: 0, printingsNotOwned: 0,
  });
});

describe("state 1 — entry", () => {
  it("draws its modes as a tablist, each tab naming the panel it shows", () => {
    render(<ImportEntry />);
    expectModeTabs(deckImportCopy.entry.heading);
  });

  it("offers paste and file, and no link mode", () => {
    render(<ImportEntry />);
    expect(screen.getByRole("tab", { name: /Paste a list/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Upload a file/ })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.getByText(deckImportCopy.entry.sub)).toBeTruthy();
    // The switch spans a phone's width (Hugh, 2026-11-24).
    expect(screen.getByRole("tablist").className).toContain("w-full");
    expect(pasteBox()).toBeTruthy();
    expect(nameBox()).toBeTruthy();
  });

  it("holds the submit until there is a list and a name", () => {
    render(<ImportEntry />);
    // Before a paste there is no figure to name, so the button carries the
    // generic label rather than promising to import nothing.
    const button = screen.getByRole("button", { name: deckImportCopy.entry.submit });
    expect(button).toHaveProperty("disabled", true);
    fillPaste();
    expect(screen.getByRole("button", { name: "Import 2 cards" })).toHaveProperty("disabled", false);
  });

  it("sends a successful import to its new deck", async () => {
    render(<ImportEntry />);
    fillPaste();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/decks/deck-1?imported=1"));
    expect(importDeck).toHaveBeenCalledWith({
      text: "1 Sol Ring\n1 Cultivate",
      source: "paste",
      name: "Borrowed deck",
    });
  });

  it("carries the printing counts to the arrival strip (deck printings)", async () => {
    importDeck.mockResolvedValue({
      ok: true, deckId: "deck-1", unresolvedCount: 0, notes: [], printingsKept: 12, printingsNotOwned: 3,
    });
    render(<ImportEntry />);
    fillPaste();
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/decks/deck-1?imported=1&printings=12-3"));
  });

  it("skips the picker when the source declares its own commander", async () => {
    // §Commander: a declared commander is used and nothing is said. A confirmation
    // step for a fact we already have is friction, so the import lands directly.
    render(<ImportEntry />);
    fireEvent.change(pasteBox(), {
      target: { value: "1 Atraxa, Praetors' Voice *CMDR*\n1 Sol Ring" },
    });
    fireEvent.change(nameBox(), { target: { value: "Borrowed deck" } });
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/decks/deck-1?imported=1"));
    expect(screen.queryByText(deckImportCopy.commander.heading)).toBeNull();
    // No commanderOracleId is sent: the server action reads the declaration itself.
    expect(importDeck.mock.calls[0][0].commanderOracleId).toBeUndefined();
  });

  it("writes one deck when the button is clicked twice in the same tick", async () => {
    // `pending` only turns true on the re-render after `startTransition`, so both
    // clicks read it as false. `importDeck` does not dedupe, so an unguarded second
    // click is a second deck.
    render(<ImportEntry />);
    fillPaste();
    const button = screen.getByRole("button", { name: /^Import \d+ cards$/ });
    // Both clicks inside one `act` batch: `fireEvent` flushes a render between
    // calls, which hands the second click a `pending` of true and tests nothing.
    await act(async () => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith("/decks/deck-1?imported=1"));
    expect(importDeck).toHaveBeenCalledTimes(1);
  });
});

describe("state 3 — parsing", () => {
  it("replaces the field block with the waiting treatment and announces it", async () => {
    let settle = () => {};
    importDeck.mockReturnValue(
      new Promise((resolve) => {
        settle = () => resolve({ ok: true, deckId: "deck-1", unresolvedCount: 0, notes: [] });
      }),
    );
    render(<ImportEntry />);
    fillPaste();
    submit();

    await screen.findByText(deckImportCopy.parsing.heading);
    expect(screen.getByRole("status").textContent).toBe(deckImportCopy.parsing.live);
    expect(screen.queryByLabelText(deckImportCopy.entry.pasteLabel)).toBeNull();
    // No determinate figure: a single server action reports no progress.
    expect(screen.queryByText(/\d+ \/ \d+/)).toBeNull();

    settle();
    await waitFor(() => expect(push).toHaveBeenCalled());
  });
});

describe("state 8 — file rejected", () => {
  it("rejects an oversized file before it reaches the server", async () => {
    render(<ImportEntry />);
    const big = new File(["x"], "commander-deck.csv", { type: "text/csv" });
    Object.defineProperty(big, "size", { value: DECK_IMPORT_FILE_MAX_BYTES + 1 });
    pickFile(big);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(deckImportCopy.failures.fileRejected.heading);
    expect(alert.textContent).toContain("2 MB");
    expect(alert.textContent).toContain(".csv");
    // One byte over, so the size must not read as the cap it broke.
    expect(alert.textContent).toContain("2.1 MB");
    expect(importDeck).not.toHaveBeenCalled();
  });

  it("rejects a file that is not a .csv or .txt", async () => {
    render(<ImportEntry />);
    pickFile(new File(["x"], "commander-deck.xlsx"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(".xlsx");
    expect(screen.getByRole("button", { name: deckImportCopy.failures.fileRejected.action })).toBeTruthy();
  });
});

describe("state 9 — nothing matched", () => {
  it("names the line count and leaves the paste alone", async () => {
    importDeck.mockResolvedValue({ ok: false, reason: "noneMatched", lineCount: 12, notes: [] });
    render(<ImportEntry />);
    fillPaste();
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(deckImportCopy.failures.noneMatched.heading);
    expect(alert.textContent).toContain("12 lines");
    expect(pasteBox()).toHaveProperty("value", "1 Sol Ring\n1 Cultivate");
    expect(screen.getByRole("button", { name: deckImportCopy.failures.noneMatched.action })).toBeTruthy();
  });
});

describe("a CSV-shaped upload that failed to parse", () => {
  it("names the problem and leaves the paste alone", async () => {
    importDeck.mockResolvedValue({
      ok: false,
      reason: "csvInvalid",
      detail: 'Row 3: invalid quantity "abc"',
      notes: [],
    });
    render(<ImportEntry />);
    fillPaste();
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain('Row 3: invalid quantity "abc"');
    expect(pasteBox()).toHaveProperty("value", "1 Sol Ring\n1 Cultivate");
    // Mode-agnostic copy on purpose: this is reachable from a paste as well
    // as a file, and the action must not promise a file dialog it cannot open.
    expect(screen.getByRole("button", { name: deckImportCopy.failures.badCsv.action })).toBeTruthy();
  });
});

describe("state 10 — nothing parsed", () => {
  it("reports an empty deck without a retry", async () => {
    importDeck.mockResolvedValue({ ok: false, reason: "noRows", notes: [] });
    render(<ImportEntry />);
    fillPaste();
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(deckImportCopy.failures.empty.heading);
    expect(screen.getByRole("button", { name: deckImportCopy.failures.empty.action })).toBeTruthy();
    expect(screen.queryByRole("button", { name: deckImportCopy.failures.badCsv.action })).toBeNull();
  });

  it("keeps the list on the page when the server action throws", async () => {
    // A throw inside the transition otherwise reaches the error boundary and
    // takes the pasted list with it.
    importDeck.mockRejectedValueOnce(new Error("That file is too large (max 2 MB)"));
    render(<ImportEntry />);
    fillPaste();
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(deckImportCopy.failures.unexpected.heading);
    // The cap is the player's to fix, so the banner names it rather than blaming
    // our end and inviting a retry that cannot succeed.
    expect(alert.textContent).toContain("That file is too large (max 2 MB)");
    expect(screen.getByRole("button", { name: deckImportCopy.failures.unexpected.action })).toBeTruthy();
    expect((pasteBox() as HTMLTextAreaElement).value).toContain("Sol Ring");
    expect(push).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// States 11–12 — commander selection
// ---------------------------------------------------------------------------

const candidate = (name: string, sourceLine: number, over = {}) => ({
  oracleId: `oracle-${sourceLine}`,
  name,
  sourceLine,
  colorIdentity: ["G"],
  imageUri: null,
  owned: true,
  ...over,
});

function needsCommander(candidates: ReturnType<typeof candidate>[], lineCount: number) {
  importDeck.mockResolvedValueOnce({
    ok: false,
    reason: "commanderNeeded",
    candidates,
    lineCount,
    notes: [],
  });
}

describe("state 11 — commander picker", () => {
  it("lists exactly the legendary creatures the import brought, each with its line", async () => {
    needsCommander(
      [
        candidate("Atraxa, Praetors' Voice", 4),
        candidate("Tymna the Weaver", 17, { owned: false }),
        candidate("Kenrith, the Returned King", 42),
      ],
      99,
    );
    render(<ImportEntry />);
    fillPaste();
    submit();

    await screen.findByText(deckImportCopy.commander.heading);
    expect(screen.getByText("3 legendary creatures in this import")).toBeTruthy();
    const rows = screen.getAllByRole("button", { pressed: false });
    expect(rows.map((r) => r.querySelector("p")?.textContent)).toEqual([
      "Atraxa, Praetors' Voice",
      "Tymna the Weaver",
      "Kenrith, the Returned King",
    ]);
    // The line number is what separates two similar legends.
    expect(screen.getByText("Green · line 4 · you own it")).toBeTruthy();
    expect(screen.getByText("Green · line 17 · not in your collection")).toBeTruthy();
    expect(screen.getByText("Green · line 42 · you own it")).toBeTruthy();
    // Nothing was written on the first pass.
    expect(push).not.toHaveBeenCalled();
  });

  it("re-sends the same list with the picked commander and the edited name", async () => {
    needsCommander([candidate("Atraxa, Praetors' Voice", 4)], 99);
    render(<ImportEntry />);
    fillPaste();
    submit();

    await screen.findByText(deckImportCopy.commander.heading);
    fireEvent.click(screen.getByRole("button", { name: /Atraxa/ }));
    // Pre-filled from the entry surface, and editable.
    const nameField = screen.getByLabelText(deckImportCopy.commander.nameLabel) as HTMLInputElement;
    expect(nameField.value).toBe("Borrowed deck");
    fireEvent.change(nameField, { target: { value: "Atraxa, borrowed" } });
    fireEvent.click(screen.getAllByRole("button", { name: deckImportCopy.commander.submit })[0]);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/decks/deck-1?imported=1"));
    expect(importDeck).toHaveBeenLastCalledWith({
      text: "1 Sol Ring\n1 Cultivate",
      source: "paste",
      name: "Atraxa, borrowed",
      commanderOracleId: "oracle-4",
      // Stated, not omitted: an empty second slot on the second pass is the
      // player's answer that this deck has one commander, and the action reads
      // an absent key as the paste's own declaration standing.
      partnerOracleId: null,
    });
  });

  it("drops the picker when the second pass fails, so the banner is reachable", async () => {
    // The picker outranks the banner in the render, so a failure that left the
    // step standing would set a message nobody could ever see.
    needsCommander([candidate("Atraxa, Praetors' Voice", 4)], 99);
    render(<ImportEntry />);
    fillPaste();
    submit();

    await screen.findByText(deckImportCopy.commander.heading);
    fireEvent.click(screen.getByRole("button", { name: /Atraxa/ }));
    fireEvent.change(screen.getByLabelText(deckImportCopy.commander.nameLabel), {
      target: { value: "Atraxa, borrowed" },
    });
    importDeck.mockResolvedValue({ ok: false, reason: "noneMatched", lineCount: 12, notes: [] });
    fireEvent.click(screen.getAllByRole("button", { name: deckImportCopy.commander.submit })[0]);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(deckImportCopy.failures.noneMatched.heading);
    expect(screen.queryByText(deckImportCopy.commander.heading)).toBeNull();
    // The name edited in the picker survives the trip back, or the player retypes it.
    expect(nameBox()).toHaveProperty("value", "Atraxa, borrowed");
    expect(push).not.toHaveBeenCalled();
  });

  it("holds the submit until a commander is picked", async () => {
    needsCommander([candidate("Atraxa, Praetors' Voice", 4)], 99);
    render(<ImportEntry />);
    fillPaste();
    submit();

    await screen.findByText(deckImportCopy.commander.heading);
    for (const button of screen.getAllByRole("button", { name: deckImportCopy.commander.submit })) {
      expect(button).toHaveProperty("disabled", true);
    }
  });
});

describe("state 12 — no legendary creature", () => {
  it("reads as a dead end and creates nothing", async () => {
    needsCommander([], 99);
    render(<ImportEntry />);
    fillPaste();
    submit();

    const dead = await screen.findByRole("alert");
    expect(dead.textContent).toContain(deckImportCopy.commander.noneHeading);
    expect(dead.textContent).toContain("none of these 99 lines is one");
    expect(dead.textContent).toContain("Nothing was created");
    // No picker, and above all no deck.
    expect(screen.queryByText(deckImportCopy.commander.heading)).toBeNull();
    expect(screen.queryByRole("button", { name: deckImportCopy.commander.submit })).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(importDeck).toHaveBeenCalledTimes(1);
  });

  it("offers the way back to the list, and the way out to /decks/new", async () => {
    // Twice: the way back re-submits, and that pass is the same dead end.
    needsCommander([], 99);
    needsCommander([], 99);
    render(<ImportEntry />);
    fillPaste();
    submit();

    await screen.findByRole("button", { name: deckImportCopy.commander.noneBack });
    fireEvent.click(screen.getByRole("button", { name: deckImportCopy.commander.noneBack }));
    // The list is still here, exactly as the reassurance line says.
    expect((pasteBox() as HTMLTextAreaElement).value).toContain("Sol Ring");

    submit();
    await screen.findByRole("button", { name: deckImportCopy.commander.noneCta });
    fireEvent.click(screen.getByRole("button", { name: deckImportCopy.commander.noneCta }));
    expect(push).toHaveBeenCalledWith("/decks/new");
    expect(pushed).toContain("/decks/new");
  });
});

describe("a new step opens at the page's top", () => {
  const scrollTo = vi.fn();
  const at = (y: number) => Object.defineProperty(window, "scrollY", { value: y, configurable: true, writable: true });
  beforeEach(() => { scrollTo.mockReset().mockImplementation(() => at(0)); vi.stubGlobal("scrollTo", scrollTo); });
  afterEach(() => { at(0); vi.unstubAllGlobals(); });

  it("draws the commander step from its top", async () => {
    let answer: (v: unknown) => void = () => {};
    importDeck.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    render(<ImportEntry />);
    fillPaste();
    submit();
    at(400);
    await act(async () => answer({ ok: false, reason: "commanderNeeded", candidates: [candidate("Atraxa, Praetors' Voice", 4)], lineCount: 99, notes: [] }));
    expect(screen.getByText(deckImportCopy.commander.heading)).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe("the Archidekt link tab", () => {
  const LINK = "https://archidekt.com/decks/123456/father_and_son";
  const linkBox = () => screen.getByLabelText(deckImportCopy.entry.linkLabel) as HTMLInputElement;
  const openTab = () => fireEvent.click(screen.getByRole("tab", { name: deckImportCopy.entry.modeLink }));
  const go = () => fireEvent.click(screen.getByRole("button", { name: /^Import/ }));

  it("opens on Paste and asks a link for no name", () => {
    render(<ImportEntry links />);
    expect(pasteBox()).toBeTruthy();
    openTab();
    expect(screen.queryByLabelText(deckImportCopy.commander.nameLabel)).toBeNull();
  });

  it("moves an address pasted as a list to the tab, only with the switch on", () => {
    const { unmount } = render(<ImportEntry links />);
    fireEvent.change(pasteBox(), { target: { value: LINK } });
    expect(linkBox().value).toBe(LINK);
    unmount();
    render(<ImportEntry />);
    fireEvent.change(pasteBox(), { target: { value: LINK } });
    expect(pasteBox()).toHaveValue(LINK);
  });

  it("sends the link and arrives with where the deck came from", async () => {
    importDeck.mockResolvedValue({
      ok: true, deckId: "deck-1", unresolvedCount: 0, notes: [], printingsKept: 0, printingsNotOwned: 0, link: { deckId: "123456", cards: 99 },
    });
    render(<ImportEntry links />);
    openTab();
    fireEvent.change(linkBox(), { target: { value: LINK } });
    go();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/decks/deck-1?imported=1&archidekt=123456-99"));
    expect(importDeck).toHaveBeenCalledWith({ text: LINK, source: "link", name: "" });
  });

  it("names a Moxfield link and a wrong one without asking the server", () => {
    render(<ImportEntry links />);
    openTab();
    fireEvent.change(linkBox(), { target: { value: "https://moxfield.com/decks/abc" } });
    go();
    expect(screen.getByText(deckImportCopy.failures.linkMoxfield.heading)).toBeTruthy();
    fireEvent.change(linkBox(), { target: { value: "hello" } });
    go();
    expect(screen.getByText(deckImportCopy.failures.linkNotDeck.heading)).toBeTruthy();
    expect(importDeck).not.toHaveBeenCalled();
  });

  it("keeps the link when Archidekt does not answer, and tries it again", async () => {
    importDeck.mockResolvedValue({ ok: false, reason: "linkNoAnswer", notes: [] });
    render(<ImportEntry links />);
    openTab();
    fireEvent.change(linkBox(), { target: { value: LINK } });
    go();
    await waitFor(() => expect(screen.getByText(deckImportCopy.failures.linkNoAnswer.heading)).toBeTruthy());
    expect(linkBox().value).toBe(LINK);
    fireEvent.click(screen.getByRole("button", { name: deckImportCopy.failures.linkNoAnswer.action }));
    await waitFor(() => expect(importDeck).toHaveBeenCalledTimes(2));
  });

  it("keeps the tick locked when a lost press's retry finds Archidekt not answering", async () => {
    importDeck.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ ok: false, reason: "linkNoAnswer", notes: [] });
    render(<ImportEntry links ownDefault />);
    openTab();
    fireEvent.change(linkBox(), { target: { value: LINK } });
    go();
    fireEvent.click(await screen.findByRole("button", { name: deckImportCopy.failures.addFailed.action }));
    await waitFor(() => expect(screen.getByText(deckImportCopy.failures.linkNoAnswer.heading)).toBeTruthy());
    expect(screen.getByRole("checkbox")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: deckImportCopy.failures.linkNoAnswer.action }));
    await waitFor(() => expect(importDeck).toHaveBeenCalledTimes(3));
    expect(importDeck.mock.calls[2][0].actionId).toBe(importDeck.mock.calls[0][0].actionId);
  });
});
