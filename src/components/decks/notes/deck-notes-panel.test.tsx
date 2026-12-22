import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeckNotesView, NoteView } from "../../../lib/decks/notes-types";
import { formatTag } from "../../../lib/decks/notes-body";
import { formatNoteDate } from "./note-row";
import { deckDescriptionCopy } from "../../../lib/copy/deck-description";
import { deckNotesCopy } from "../../../lib/copy/deck-notes";

const stub = vi.hoisted(() => ({
  addNote: vi.fn(),
  editNote: vi.fn(),
  setNoteDone: vi.fn(),
  deleteNote: vi.fn(),
  searchNoteCards: vi.fn(),
  open: vi.fn(),
}));

vi.mock("../../../app/decks/notes-actions", () => ({
  addNote: stub.addNote, editNote: stub.editNote, setNoteDone: stub.setNoteDone, deleteNote: stub.deleteNote, searchNoteCards: stub.searchNoteCards,
}));
// The scrolls are `reveal`'s; its eased motion is `reveal`'s own test.
vi.mock("../../../lib/ui/reveal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/ui/reveal")>()),
  reveal: vi.fn(),
  appScrolling: vi.fn(() => false),
}));
vi.mock("../../cards/card-detail-provider", async () => (await import("../../../test/card-detail-mock")).withSplitHooks({
  useCardDetail: () => ({ open: stub.open }),
  CardSet: ({ children }: { children: React.ReactNode }) => children, useCardSet: () => () => null,
}));

const { DeckNotesPanel } = await import("./deck-notes-panel");
const { reveal, appScrolling } = await import("../../../lib/ui/reveal");

const DECK = "22222222-2222-4222-8222-222222222222";
const SOL = "6d0a5f7e-1111-4222-8333-444455556666";
const cardsInDeck = [{ oracleId: SOL, name: "Sol Ring", typeLine: "Artifact", imageUri: null }];

// Dates are formatted in LOCAL time and a year other than the current one is written out, so a fixture is built at local
// noon in the current year: a UTC literal drifts a day at +12 and beyond, and a pinned year goes red when the clock leaves it.
const YEAR = new Date().getFullYear();
const at = (year: number, month: number, day: number) => new Date(year, month, day, 12).toISOString();
const note = (id: string, text: string, over: Partial<NoteView> = {}): NoteView => ({
  id, body: text, drawn: [{ kind: "text", text }], createdAt: at(YEAR, 9, 2), doneAt: null, ...over,
});
let clock = 1000;
const view = (open: NoteView[], done: NoteView[] = []): DeckNotesView => ({ open, done, readAt: ++clock });
// No user-event in this repo: a click is a click, and typing sets the whole value (the caret lands at the end).
const click = (el: HTMLElement) => { fireEvent.click(el); };
const type = (el: HTMLElement, text: string) => { fireEvent.change(el, { target: { value: ((el as HTMLInputElement).value ?? "") + text } }); };
const key = (el: HTMLElement, k: string) => { fireEvent.keyDown(el, { key: k }); };
const mount = (notes: DeckNotesView) => render(<DeckNotesPanel deckId={DECK} notes={notes} deckCards={cardsInDeck} />);

beforeEach(() => {
  vi.clearAllMocks();
  stub.addNote.mockResolvedValue({ ok: true, notes: null });
  stub.editNote.mockResolvedValue({ ok: true, notes: null });
  stub.setNoteDone.mockResolvedValue({ ok: true, notes: null });
  stub.deleteNote.mockResolvedValue({ ok: true, notes: null });
  stub.searchNoteCards.mockResolvedValue([]);
});
afterEach(cleanup);

describe("an empty deck", () => {
  it("draws the empty state and the input, with no Done group", () => {
    mount(view([]));
    expect(screen.getByText(deckNotesCopy.empty.heading)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder })).toBeTruthy();
    expect(screen.queryByText(/Done \(/)).toBeNull();
  });
});

describe("a deck with notes", () => {
  it("keeps the pitch above the field and the list, as the empty state draws it", () => {
    mount(view([note("n1", "swap the mana rock")]));
    expect(screen.getByText(deckNotesCopy.empty.heading)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder })).toBeTruthy();
    expect(screen.getByText("swap the mana rock")).toBeTruthy();
  });

  it("draws the count before the field has focus", () => {
    mount(view([]));
    expect(screen.getByText("0 / 140")).toBeTruthy();
  });

  it("takes the accent on the TaggedBox frame when the field has focus", () => {
    mount(view([]));
    const frame = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }).closest("[data-framed-box]") as HTMLElement;
    expect(frame.className).toContain("focus-within:border-[color:var(--accent)]");
    expect(frame.className).toContain("border-[color:var(--border-strong)]");
  });
});

describe("formatNoteDate", () => {
  const now = new Date(YEAR, 9, 12, 12);
  it("writes the month first (US), naming the year only outside the current one", () => {
    expect(formatNoteDate(at(YEAR, 9, 2), now)).toBe("Oct 2");
    expect(formatNoteDate(at(YEAR, 9, 30), now)).toBe("Oct 30");
    expect(formatNoteDate(at(YEAR, 8, 2), now)).toBe("Sep 2");
    expect(formatNoteDate(at(YEAR - 1, 9, 2), now)).toBe(`Oct 2, ${YEAR - 1}`);
  });

  it("dates the add hint month first", () => {
    mount(view([note("a", "x")]));
    const d = new Date();
    const month = d.toLocaleDateString("en-US", { month: "short" });
    expect(screen.getByText(`Enter adds · dated ${month} ${d.getDate()}`)).toBeTruthy();
  });
});

describe("the list", () => {
  it("shows six open notes in the order given, then Show all N", async () => {
    const open = Array.from({ length: 8 }, (_, i) => note(`n${i}`, `note ${i}`));
    mount(view(open));
    expect(screen.getAllByRole("checkbox")).toHaveLength(6);
    expect(screen.getAllByText(/^note \d$/).map((el) => el.textContent)).toEqual(["note 0", "note 1", "note 2", "note 3", "note 4", "note 5"]);
    click(screen.getByRole("button", { name: "Show all 8" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(8);
  });

  it("keeps Done (N) closed until pressed, and dates a done note by its own date", async () => {
    // The year is read off the clock: the date is written bare only inside the current year, so a fixture
    // pinned to a calendar year goes red the day the clock leaves it (the clock-shifted run found this one).
    const year = new Date().getFullYear();
    mount(view([note("a", "open one")], [note("b", "finished", { doneAt: at(year, 2, 9) })]));
    expect(screen.queryByText("finished")).toBeNull();
    click(screen.getByRole("button", { name: /Done \(1\)/ }));
    expect(screen.getByText("finished")).toBeTruthy();
    expect(screen.getAllByText("done Mar 9").length).toBeGreaterThan(0);
  });

  it("writes the year on a done note from another year", () => {
    const year = new Date().getFullYear() - 1;
    mount(view([note("a", "open one")], [note("b", "finished", { doneAt: at(year, 2, 9) })]));
    click(screen.getByRole("button", { name: /Done \(1\)/ }));
    expect(screen.getAllByText(`done Mar 9, ${year}`).length).toBeGreaterThan(0);
  });

  it("replaces the input with the cap line at 100 notes, done ones counting", () => {
    const open = Array.from({ length: 60 }, (_, i) => note(`o${i}`, `o ${i}`));
    const done = Array.from({ length: 40 }, (_, i) => note(`d${i}`, `d ${i}`, { doneAt: at(YEAR, 9, 9) }));
    mount(view(open, done));
    expect(screen.getByText(/This deck holds 100 notes/)).toBeTruthy();
    expect(screen.getByText(deckNotesCopy.add.atCapNote)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

describe("adding", () => {
  it("sends the text, clears the field and says so", async () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    type(field, "try a sweeper");
    click(screen.getByRole("button", { name: "Add" }));
    expect(stub.addNote).toHaveBeenCalledWith(DECK, "try a sweeper");
    await waitFor(() => expect((field as HTMLInputElement).value).toBe(""));
    expect(screen.getByRole("status").textContent).toBe(deckNotesCopy.announce.added);
  });

  it("keeps what was typed and shows the refusal when the write is refused", async () => {
    stub.addNote.mockResolvedValue({ ok: false, message: "We couldn’t save that note. What you typed is still here, so you can try again." });
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    type(field, "keep me");
    click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((field as HTMLInputElement).value).toBe("keep me");
  });

  it("waits on the busy edge: the label stays, the field stays editable, a second press and Enter send nothing", async () => {
    let answer!: (r: { ok: true; notes: null }) => void;
    stub.addNote.mockReturnValue(new Promise((r) => { answer = r; }));
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    type(field, "first");
    const add = screen.getByRole("button", { name: "Add" }) as HTMLButtonElement;
    click(add);
    expect(add.getAttribute("aria-busy")).toBe("true");
    expect(add.disabled).toBe(false);
    expect(add.querySelector("[data-busy-edge]")).toBeTruthy();
    expect(add.textContent).toBe("Add");
    expect(field.disabled).toBe(false);
    click(add);
    key(field, "Enter");
    expect(stub.addNote).toHaveBeenCalledTimes(1);
    answer({ ok: true, notes: null });
    await waitFor(() => expect(field.value).toBe(""));
    expect(add.getAttribute("aria-busy")).toBeNull();
  });

  it("keeps words typed while the add was out", async () => {
    let answer!: (r: { ok: true; notes: null }) => void;
    stub.addNote.mockReturnValue(new Promise((r) => { answer = r; }));
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    type(field, "first");
    click(screen.getByRole("button", { name: "Add" }));
    type(field, " and more");
    answer({ ok: true, notes: null });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(deckNotesCopy.announce.added));
    expect(field.value).toBe("first and more");
  });

  it("shows the add refusal under the field when the action throws, the words kept", async () => {
    stub.addNote.mockRejectedValue(new Error("network"));
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    type(field, "keep me");
    click(screen.getByRole("button", { name: "Add" }));
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.add.refused);
    expect(field.value).toBe("keep me");
  });

  it("disables Add for whitespace only and takes no more than 140 characters", async () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    type(field, "   ");
    expect((screen.getByRole("button", { name: "Add" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(field, { target: { value: "a".repeat(140) } });
    fireEvent.change(field, { target: { value: "a".repeat(141) } });
    expect(field.value).toBe("a".repeat(140));
  });

  it("offers this deck's cards after [[, picks with Enter and stores the tag with its id", async () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    type(field, "try [[sol");
    expect(await screen.findByRole("option", { name: /Sol Ring/ })).toBeTruthy();
    key(field, "Enter");
    expect(field.value).toBe("try [[\u2060Sol Ring]] ");
    click(screen.getByRole("button", { name: "Add" }));
    expect(stub.addNote).toHaveBeenCalledWith(DECK, `try ${formatTag(SOL, "Sol Ring")}`);
  });

  it("leaves a [[Name]] typed without picking as plain text", async () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    fireEvent.change(field, { target: { value: "see [[Mana Crypt]]" } });
    click(screen.getByRole("button", { name: "Add" }));
    expect(stub.addNote).toHaveBeenCalledWith(DECK, "see [[Mana Crypt]]");
  });

  /** The field's box on screen, in a window `innerHeight` tall (jsdom lays nothing out). */
  const at = (field: HTMLElement, top: number) => {
    field.getBoundingClientRect = () => ({ top, bottom: top + 46, left: 0, right: 300, width: 300, height: 46, x: 0, y: top, toJSON: () => ({}) });
  };

  it("inserts [[]] with the [[ ]] button and opens the picker, leaving a field with room under it where it is", async () => {
    vi.mocked(reveal).mockClear();
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    at(field, 200);
    click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
    expect(field.value).toBe("[[]]");
    expect(await screen.findByText(/Type a card name/)).toBeTruthy();
    // The list fits under the field in the window, so the page does not move (Hugh, 2026-10-20).
    expect(reveal).not.toHaveBeenCalled();
  });

  it("floats the open list over the page, outside the panel, so the deck page's sticky Add a card bar cannot cover it", async () => {
    const { container } = mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    at(field, 200);
    click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
    expect(await screen.findByText(/Type a card name/)).toBeTruthy();
    const list = screen.getByRole("listbox");
    // A portal on the body, fixed, at the picker's own z-60: above the bar's z-20 (builder-shell) and the tab bar's z-40.
    expect(container.contains(list)).toBe(false);
    expect(list.style.position).toBe("fixed");
    expect(list.style.zIndex).toBe("60");
  });

  it("brings the field to the middle of the visible area when the open list itself runs past the window, though the phone cap would fit", async () => {
    vi.mocked(reveal).mockClear();
    const { container } = mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    at(field, 200);
    // From `md` the list has no cap: here it reaches 100px past the window's foot.
    const own = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      return this.getAttribute("role") === "listbox"
        ? ({ top: 250, bottom: window.innerHeight + 100, left: 0, right: 440, width: 440, height: window.innerHeight - 150, x: 0, y: 250, toJSON: () => ({}) } as DOMRect)
        : own.call(this);
    };
    try {
      click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
      expect(await screen.findByText(/Type a card name/)).toBeTruthy();
      // The list is anchored (a portal that mounts a render after the picker opens, once its place is measured): the
      // reveal must still measure it, which it can only do once the list has mounted (Copilot, #2440 round 1).
      expect(container.contains(screen.getByRole("listbox"))).toBe(false);
      await waitFor(() => expect(reveal).toHaveBeenCalledWith(field, "center", undefined, expect.any(Function)));
      // The list is 622px tall under the field and cannot fit in 768px with it centred: the band narrows to the
      // field's own height at the window's top (middle at 768 - 622 - 23 = 123), so it is brought to the top.
      expect(vi.mocked(reveal).mock.calls.at(-1)?.[3]?.()).toEqual({ top: 0, bottom: 246 });
    } finally {
      HTMLElement.prototype.getBoundingClientRect = own;
    }
  });

  it("brings the field to the middle of the visible area when the list's room would end under a bar pinned over the window's foot", async () => {
    vi.mocked(reveal).mockClear();
    const bar = document.createElement("nav");
    bar.setAttribute("data-foot-bar", "");
    // A 74px tab bar: a field ending 260px above the window's foot has its 224px of room inside the window, but the
    // last 38px of it under the bar.
    bar.getBoundingClientRect = () => ({ top: window.innerHeight - 74, bottom: window.innerHeight, left: 0, right: 390, width: 390, height: 74, x: 0, y: window.innerHeight - 74, toJSON: () => ({}) });
    document.body.appendChild(bar);
    try {
      mount(view([note("a", "x")]));
      const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
      at(field, window.innerHeight - 306);
      click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
      expect(await screen.findByText(/Type a card name/)).toBeTruthy();
      expect(reveal).toHaveBeenCalledWith(field, "center", undefined, expect.any(Function));
    } finally {
      bar.remove();
    }
  });

  it("waits for a reveal moving the page to settle before measuring again, so it never restarts that reveal", async () => {
    vi.mocked(reveal).mockClear();
    // A reveal is moving the page when the list opens; it settles on the next check.
    vi.mocked(appScrolling).mockReturnValueOnce(true);
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    at(field, window.innerHeight - 100);
    // The caret is in the box already, as when the reader presses from inside it: the list stays open.
    field.focus();
    click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
    expect(await screen.findByText(/Type a card name/)).toBeTruthy();
    expect(reveal).not.toHaveBeenCalled();
    await new Promise((done) => setTimeout(done, 200));
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(reveal).toHaveBeenCalledWith(field, "center", undefined, expect.any(Function));
  });

  it("never starts a reveal again once the reader has moved the page themselves", async () => {
    vi.mocked(reveal).mockClear();
    // A reveal is moving the page when the list opens, so the picker's check waits for it to settle...
    vi.mocked(appScrolling).mockReturnValueOnce(true);
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    at(field, window.innerHeight - 100);
    field.focus();
    click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
    expect(await screen.findByText(/Type a card name/)).toBeTruthy();
    // ...and the reader wheels the page before it does: the waiting check is dropped, not run.
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 40 }));
    await new Promise((done) => setTimeout(done, 200));
    expect(reveal).not.toHaveBeenCalled();
  });

  it("measures the room again when the field grows on its own, the list's size unchanged", async () => {
    vi.mocked(reveal).mockClear();
    const observed: { cb: () => void; els: Element[] }[] = [];
    vi.stubGlobal("ResizeObserver", class {
      entry: { cb: () => void; els: Element[] };
      constructor(cb: () => void) { this.entry = { cb, els: [] }; observed.push(this.entry); }
      observe(el: Element) { this.entry.els.push(el); }
      disconnect() {}
    });
    try {
      mount(view([note("a", "x")]));
      const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
      at(field, 200);
      field.focus();
      click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
      expect(await screen.findByText(/Type a card name/)).toBeTruthy();
      expect(reveal).not.toHaveBeenCalled();
      // An autosized box grows by pasted blank lines: its foot drops to 100px above the window's, the list unchanged.
      field.getBoundingClientRect = () => ({ top: 200, bottom: window.innerHeight - 100, left: 0, right: 300, width: 300, height: window.innerHeight - 300, x: 0, y: 200, toJSON: () => ({}) });
      for (const o of observed) if (o.els.includes(field)) o.cb();
      expect(reveal).toHaveBeenCalledWith(field, "center", undefined, expect.any(Function));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("brings the field to the middle of the visible area when the open list would not fit under it", async () => {
    vi.mocked(reveal).mockClear();
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    at(field, window.innerHeight - 100);
    click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
    expect(await screen.findByText(/Type a card name/)).toBeTruthy();
    expect(reveal).toHaveBeenCalledWith(field, "center", undefined, expect.any(Function));
  });

  it.each([
    // Room to centre: the band is the whole visible area, the visual viewport's top to its foot.
    { height: 900, fieldTop: 800, band: { top: 10, bottom: 910 } },
    // A short band (a keyboard up): centred, the list's 224px would run past the foot, so the band narrows and the
    // field sits as high as the list needs (46px field: middle at 310 - 224 - 23).
    { height: 300, fieldTop: 280, band: { top: 10, bottom: 116 } },
  ])("names the visible band to centre in: the visual viewport, narrowed for the list ($height tall)", async ({ height, fieldTop, band }) => {
    vi.mocked(reveal).mockClear();
    const vv = { offsetTop: 10, height, addEventListener() {}, removeEventListener() {} };
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
    try {
      mount(view([note("a", "x")]));
      const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
      at(field, fieldTop);
      click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
      expect(await screen.findByText(/Type a card name/)).toBeTruthy();
      expect(vi.mocked(reveal).mock.calls.at(-1)?.[3]?.()).toEqual(band);
    } finally {
      Object.defineProperty(window, "visualViewport", { configurable: true, value: undefined });
    }
  });

  it("shows any card after the deck's, and a refused search in place", async () => {
    stub.searchNoteCards.mockResolvedValue(null);
    mount(view([note("a", "x")]));
    type(screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }), "[[zz");
    expect(await screen.findByText(deckNotesCopy.picker.refused)).toBeTruthy();
  });
});

describe("the freshest view wins", () => {
  it("shows the notes a write answered with, and ignores a page payload that was read earlier", async () => {
    const before = view([note("a", "old note")]);
    const after = { ...view([note("a", "old note"), note("b", "just added")]), readAt: before.readAt + 10 };
    stub.addNote.mockResolvedValue({ ok: true, notes: after });
    const { rerender } = mount(before);
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    type(field, "just added");
    click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("just added")).toBeTruthy();
    // A refresh that was read BEFORE the write lands late: the panel keeps what it knows.
    rerender(<DeckNotesPanel deckId={DECK} notes={before} deckCards={cardsInDeck} />);
    expect(screen.getByText("just added")).toBeTruthy();
    // A payload read after it is adopted.
    rerender(<DeckNotesPanel deckId={DECK} notes={{ ...view([note("c", "from elsewhere")]), readAt: after.readAt + 5 }} deckCards={cardsInDeck} />);
    expect(screen.getByText("from elsewhere")).toBeTruthy();
    expect(screen.queryByText("just added")).toBeNull();
  });
});

describe("the add field's guards", () => {
  it("does not submit whitespace on Enter, as the Add button does not either", () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    type(field, "   ");
    key(field, "Enter");
    expect(stub.addNote).not.toHaveBeenCalled();
  });

  it("does not submit an unfinished [[query on Enter while the picker is open", () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    type(field, "[[zzq");
    key(field, "Enter");
    expect(stub.addNote).not.toHaveBeenCalled();
  });

  it("refuses the [[ ]] button when it would take the field past the cap", () => {
    mount(view([note("a", "x")]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement;
    type(field, "x".repeat(138));
    click(screen.getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }));
    expect(field.value).toBe("x".repeat(138));
  });
});

describe("writes run one at a time", () => {
  it("starts the second write only after the first has answered", async () => {
    let release!: (v: unknown) => void;
    stub.setNoteDone.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    mount(view([note("a", "first"), note("b", "second")]));
    click(screen.getByRole("checkbox", { name: "Done: first" }));
    click(screen.getByRole("checkbox", { name: "Done: second" }));
    expect(stub.setNoteDone).toHaveBeenCalledTimes(1);
    release({ ok: true, notes: null });
    await waitFor(() => expect(stub.setNoteDone).toHaveBeenCalledTimes(2));
  });
});

describe("a row", () => {
  it("selects with the box named for its text, and unselects a done one", async () => {
    mount(view([note("a", "water the plants")], [note("b", "all done", { doneAt: at(YEAR, 9, 9) })]));
    click(screen.getByRole("checkbox", { name: "Done: water the plants" }));
    expect(stub.setNoteDone).toHaveBeenCalledWith(DECK, "a", true);
    click(screen.getByRole("button", { name: /Done \(1\)/ }));
    click(screen.getByRole("checkbox", { name: "Done: all done" }));
    // The panel runs its writes one at a time, so the second waits for the first to answer.
    await waitFor(() => expect(stub.setNoteDone).toHaveBeenCalledWith(DECK, "b", false));
    expect(stub.setNoteDone.mock.calls.map((c) => c[1])).toEqual(["a", "b"]);
  });

  it("shows a refused select under the row and leaves the box as it was", async () => {
    stub.setNoteDone.mockResolvedValue({ ok: false, message: deckNotesCopy.row.doneRefused });
    mount(view([note("a", "x")]));
    click(screen.getByRole("checkbox"));
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.row.doneRefused);
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
  });

  it("opens card details from a held tag and draws an unresolved one as plain text", async () => {
    const drawn: NoteView["drawn"] = [
      { kind: "text", text: "try " },
      { kind: "tag", oracleId: SOL, name: "Sol Ring", held: true, resolved: true, imageUri: null },
      { kind: "text", text: " and " },
      { kind: "tag", oracleId: "gone", name: "Gone Card", held: false, resolved: false, imageUri: null },
    ];
    mount(view([note("a", "x", { drawn })]));
    click(screen.getByRole("button", { name: "Sol Ring, card details" }));
    expect(stub.open).toHaveBeenCalledWith(SOL, undefined, null, expect.anything());
    expect(screen.getByText("Gone Card").tagName).toBe("SPAN");
    expect(screen.queryByRole("button", { name: /Gone Card/ })).toBeNull();
  });

  it("edits in place, keeps the date, and saves the serialized body", async () => {
    const body = `try ${formatTag(SOL, "Sol Ring")}`;
    mount(view([note("a", body, { drawn: [{ kind: "text", text: "try " }, { kind: "tag", oracleId: SOL, name: "Sol Ring", held: true, resolved: true, imageUri: null }] })]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.row.edit }) as HTMLInputElement;
    expect(field.value).toBe("try [[\u2060Sol Ring]]");
    expect(screen.getByText(/the date stays Oct 2/)).toBeTruthy();
    type(field, " today");
    click(screen.getByRole("button", { name: "Save" }));
    expect(stub.editNote).toHaveBeenCalledWith(DECK, "a", `try ${formatTag(SOL, "Sol Ring")} today`);
  });

  it("edit waits on the busy edge, keeps the words typed meanwhile and stays open", async () => {
    let answer!: (r: { ok: true; notes: null }) => void;
    stub.editNote.mockReturnValue(new Promise((r) => { answer = r; }));
    mount(view([note("a", "plain")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.row.edit }) as HTMLInputElement;
    type(field, " one");
    const save = screen.getByRole("button", { name: deckNotesCopy.edit.save }) as HTMLButtonElement;
    click(save);
    expect(save.getAttribute("aria-busy")).toBe("true");
    expect(save.querySelector("[data-busy-edge]")).toBeTruthy();
    expect(field.disabled).toBe(false);
    type(field, " two");
    answer({ ok: true, notes: null });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(deckNotesCopy.announce.saved));
    expect((screen.getByRole("combobox", { name: deckNotesCopy.row.edit }) as HTMLInputElement).value).toBe("plain one two");
  });

  it("edit shows the refusal under the field when the action throws, field stays open", async () => {
    stub.editNote.mockRejectedValue(new Error("network"));
    mount(view([note("a", "plain")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    type(screen.getByRole("combobox", { name: deckNotesCopy.row.edit }), " more");
    click(screen.getByRole("button", { name: deckNotesCopy.edit.save }));
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.edit.refused);
    expect(screen.getByRole("combobox", { name: deckNotesCopy.row.edit })).toBeTruthy();
  });

  it("edit: Cancel while the save is out does not hide a refusal that lands after", async () => {
    let answer!: (r: { ok: false; message: string }) => void;
    stub.editNote.mockReturnValue(new Promise((r) => { answer = r; }));
    mount(view([note("a", "plain")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    type(screen.getByRole("combobox", { name: deckNotesCopy.row.edit }), " more");
    click(screen.getByRole("button", { name: deckNotesCopy.edit.save }));
    click(screen.getByRole("button", { name: deckNotesCopy.edit.cancel }));
    answer({ ok: false, message: deckNotesCopy.edit.refused });
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.edit.refused);
  });

  it("edit: Cancel then Edit again while a save is out leaves the reopened editor alone when it lands", async () => {
    let answer!: (r: { ok: true; notes: null }) => void;
    stub.editNote.mockReturnValue(new Promise((r) => { answer = r; }));
    mount(view([note("a", "plain")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    click(screen.getByRole("button", { name: deckNotesCopy.edit.save }));
    click(screen.getByRole("button", { name: deckNotesCopy.edit.cancel }));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    answer({ ok: true, notes: null });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(deckNotesCopy.announce.saved));
    expect(screen.getByRole("combobox", { name: deckNotesCopy.row.edit })).toBeTruthy();
  });

  it("deletes only after the confirm, and Keep it leaves the note", async () => {
    mount(view([note("a", "doomed")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.delete }));
    const pane = screen.getByText(deckNotesCopy.confirm.heading).closest("div")!.parentElement!;
    click(within(pane).getByRole("button", { name: deckNotesCopy.confirm.no }));
    expect(stub.deleteNote).not.toHaveBeenCalled();
    click(screen.getByRole("button", { name: deckNotesCopy.row.delete }));
    click(screen.getByRole("button", { name: "Delete" }));
    expect(stub.deleteNote).toHaveBeenCalledWith(DECK, "a");
  });

  it("floats the confirm from its trigger and closes it on Escape", () => {
    mount(view([note("a", "doomed")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.delete }));
    const pane = screen.getByText(deckNotesCopy.confirm.heading).closest("div")!.parentElement!;
    key(pane, "Escape");
    expect(screen.queryByText(deckNotesCopy.confirm.heading)).toBeNull();
    expect(stub.deleteNote).not.toHaveBeenCalled();
  });

  it("hands focus back to the control that opened the confirm when Keep it closes it", async () => {
    mount(view([note("a", "doomed")]));
    const opener = screen.getByRole("button", { name: deckNotesCopy.row.delete });
    click(opener);
    const pane = screen.getByText(deckNotesCopy.confirm.heading).closest("div")!.parentElement!;
    click(within(pane).getByRole("button", { name: deckNotesCopy.confirm.no }));
    // jsdom has no media query, so the phone's More button is the one that answers; either is a real opener.
    const more = screen.getByRole("button", { name: deckNotesCopy.row.more });
    await waitFor(() => expect([opener, more]).toContain(document.activeElement));
  });
});

describe("Instant presses: done, reopen and delete draw at the press", () => {
  const held = () => {
    let release!: (v: unknown) => void;
    const p = new Promise((r) => { release = r; });
    return { p, release };
  };
  const doneNote = (id: string, text: string) => note(id, text, { doneAt: at(YEAR, 9, 9) });

  it("draws Mark done at the press, before the answer, with no busy state", () => {
    const h = held();
    stub.setNoteDone.mockReturnValueOnce(h.p);
    mount(view([note("a", "water")]));
    click(screen.getByRole("checkbox", { name: "Done: water" }));
    expect(screen.getByRole("checkbox", { name: "Done: water" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Done: water" }).hasAttribute("disabled")).toBe(false);
    h.release({ ok: true, notes: null });
  });

  it("moves the row under Done once the beat is over, the answer still out", async () => {
    const h = held();
    stub.setNoteDone.mockReturnValueOnce(h.p);
    mount(view([note("a", "water")]));
    click(screen.getByRole("checkbox", { name: "Done: water" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Done \(1\)/ })).toBeTruthy());
    h.release({ ok: true, notes: null });
  });

  it("sends nothing for a second press on the box during the beat", () => {
    const h = held();
    stub.setNoteDone.mockReturnValue(h.p);
    mount(view([note("a", "water")]));
    const box = screen.getByRole("checkbox", { name: "Done: water" });
    click(box);
    click(box);
    expect(stub.setNoteDone).toHaveBeenCalledTimes(1);
    h.release({ ok: true, notes: null });
  });

  it("sends nothing for a second press after the answer landed but inside the beat", async () => {
    stub.setNoteDone.mockResolvedValue({ ok: true, notes: view([], [doneNote("a", "water")]) });
    mount(view([note("a", "water")]));
    const box = screen.getByRole("checkbox", { name: "Done: water" });
    click(box);
    await waitFor(() => expect(stub.setNoteDone).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    click(box);
    expect(stub.setNoteDone).toHaveBeenCalledTimes(1);
  });

  it("draws Reopen at the press: the row is back in the open list at once", () => {
    const h = held();
    stub.setNoteDone.mockReturnValueOnce(h.p);
    mount(view([], [doneNote("b", "old")]));
    click(screen.getByRole("button", { name: /Done \(1\)/ }));
    click(screen.getByRole("checkbox", { name: "Done: old" }));
    expect(screen.queryByRole("button", { name: /Done \(/ })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Done: old" }).getAttribute("aria-checked")).toBe("false");
    expect(stub.setNoteDone).toHaveBeenCalledWith(DECK, "b", false);
    h.release({ ok: true, notes: null });
  });

  it("sends nothing for a second press on a Reopened row that remounted in the open list", () => {
    const h = held();
    stub.setNoteDone.mockReturnValue(h.p);
    mount(view([], [doneNote("b", "old")]));
    click(screen.getByRole("button", { name: /Done \(1\)/ }));
    click(screen.getByRole("checkbox", { name: "Done: old" }));
    click(screen.getByRole("checkbox", { name: "Done: old" }));
    expect(stub.setNoteDone).toHaveBeenCalledTimes(1);
    h.release({ ok: true, notes: null });
  });

  it("announces a refusal after the success line, so the live region ends on the truth", async () => {
    stub.setNoteDone.mockResolvedValueOnce({ ok: false, message: deckNotesCopy.row.doneRefused });
    mount(view([note("a", "water")]));
    click(screen.getByRole("checkbox", { name: "Done: water" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(deckNotesCopy.row.doneRefused));
  });

  it("takes a refused Reopen back and says so under the row", async () => {
    stub.setNoteDone.mockResolvedValueOnce({ ok: false, message: deckNotesCopy.row.reopenRefused });
    mount(view([], [doneNote("b", "old")]));
    click(screen.getByRole("button", { name: /Done \(1\)/ }));
    click(screen.getByRole("checkbox", { name: "Done: old" }));
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.row.reopenRefused);
    expect(screen.getByRole("checkbox", { name: "Done: old" }).getAttribute("aria-checked")).toBe("true");
  });

  it("takes a refused Mark done back to the open list with the line under the row", async () => {
    stub.setNoteDone.mockResolvedValueOnce({ ok: false, message: deckNotesCopy.row.doneRefused });
    mount(view([note("a", "water")]));
    click(screen.getByRole("checkbox", { name: "Done: water" }));
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.row.doneRefused);
    expect(screen.getByRole("checkbox", { name: "Done: water" }).getAttribute("aria-checked")).toBe("false");
  });

  it("removes the row at the delete press, and puts it back with the line when refused", async () => {
    const h = held();
    stub.deleteNote.mockReturnValueOnce(h.p);
    mount(view([note("a", "doomed"), note("b", "kept")]));
    click(screen.getAllByRole("button", { name: deckNotesCopy.row.delete })[0]);
    click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("checkbox", { name: "Done: doomed" })).toBeNull();
    h.release({ ok: false, message: deckNotesCopy.confirm.refused });
    expect((await screen.findByRole("alert")).textContent).toBe(deckNotesCopy.confirm.refused);
    expect(screen.getByRole("checkbox", { name: "Done: doomed" })).toBeTruthy();
  });

  it("names a refused Reopen in the toast when Done is closed on the rollback", async () => {
    // The row sits under a closed Done when its Reopen is refused: no row carries a line, so the deck toast does.
    const h = held();
    stub.setNoteDone.mockReturnValueOnce(h.p);
    mount(view([], [doneNote("b", "old"), doneNote("c", "other")]));
    click(screen.getByRole("button", { name: /Done \(2\)/ }));
    click(screen.getByRole("checkbox", { name: "Done: old" }));
    click(screen.getByRole("button", { name: /Done \(/ }));
    h.release({ ok: false, message: deckNotesCopy.row.reopenRefused });
    // The live region says it too, so the toast is the alert.
    expect((await screen.findByRole("alert")).textContent).toContain(deckNotesCopy.row.reopenRefused);
    expect(screen.getByText(deckNotesCopy.row.refusedDetail("old"))).toBeTruthy();
  });

  it("moves focus to the next row's box when the pressed row leaves its list", async () => {
    mount(view([note("a", "first"), note("b", "second")]));
    const box = screen.getByRole("checkbox", { name: "Done: first" });
    box.focus();
    click(box);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Done: second" })));
  });
});

describe("the shared tag-a-card box", () => {
  const counter = (text: string) => screen.getByText(text);

  it("draws the foot in the frame: the key, its words, then the counter", () => {
    mount(view([]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    const frame = field.closest("[data-framed-box]") as HTMLElement;
    expect(frame).toBeTruthy();
    const foot = within(frame).getByRole("button", { name: deckDescriptionCopy.notes.tagHelp.insertAria }).parentElement!;
    expect(foot.textContent).toBe("[[ ]]tag a card0 / 140");
  });

  it("keeps the counter faint until 120, warns from 120", () => {
    mount(view([]));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder });
    type(field, "a".repeat(119));
    expect(counter("119 / 140").getAttribute("style")).toContain("--fg-faint");
    type(field, "a");
    expect(counter("120 / 140").getAttribute("style")).toContain("--warning");
  });

  it("has one 'Add a note' placeholder, with no tag hint in it", () => {
    mount(view([]));
    expect((screen.getByRole("combobox", { name: deckNotesCopy.add.placeholder }) as HTMLInputElement).placeholder).toBe(deckNotesCopy.add.placeholder);
  });

  it("pins the ⓘ at the line's right edge, top 9, not centered", () => {
    mount(view([]));
    const info = screen.getByRole("button", { name: deckNotesCopy.help.infoAria });
    expect(info.className).toContain("absolute");
    expect(info.className).toContain("right-[11px]");
    expect(info.className).toContain("top-[9px]");
    expect(info.className).not.toContain("top-1/2");
  });

  it("puts only Add in the action row, top-aligned beside the frame on desktop", () => {
    mount(view([]));
    const add = screen.getByRole("button", { name: "Add" });
    const actions = add.parentElement!;
    expect(within(actions).getAllByRole("button")).toHaveLength(1);
    expect(actions.parentElement!.className).toContain("md:items-start");
    expect(add.className).toContain("min-w-[104px]");
  });

  it("edits in the field's own frame: Cancel and Save in the row, no accent card around it", () => {
    mount(view([note("a", "try it")]));
    click(screen.getByRole("button", { name: deckNotesCopy.row.edit }));
    const field = screen.getByRole("combobox", { name: deckNotesCopy.row.edit }) as HTMLInputElement;
    expect(field.placeholder).toBe("");
    const li = field.closest("li")!;
    expect(li.className).not.toContain("--accent");
    expect(li.className).not.toContain("surface-sunken");
    expect(li.className).toContain("border-t");
    expect(field.closest("[data-framed-box]")).toBeTruthy();
    const save = within(li).getByRole("button", { name: "Save" });
    expect(within(save.parentElement!).getAllByRole("button").map((b) => b.textContent)).toEqual(["Cancel", "Save"]);
  });
});
