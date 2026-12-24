import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import { exportDialogCopy, renameCopy } from "../../lib/copy/decks-builder";
import { folderCopy } from "../../lib/copy/folders";
import { refreshCopy } from "../../lib/copy/refresh";
import { stubViewport } from "../../test-utils/stub-viewport";

const { deleteDeck, renameDeck } = vi.hoisted(() => ({
  deleteDeck: vi.fn(),
  renameDeck: vi.fn(),
}));
vi.mock("../../app/decks/actions", () => ({ deleteDeck, renameDeck }));
const { readDeckExport } = vi.hoisted(() => ({ readDeckExport: vi.fn() }));
vi.mock("../../app/decks/export-actions", () => ({ readDeckExport }));

const { DeckCardOverflow } = await import("./deck-card-overflow");

// The dropdown is the 768px-and-up menu (decks addendum `addendum-phone-menu-sheet`, C1); below it the same rows
// are a bottom sheet, tested in its own block at the end of this file. jsdom reports every min-width false, so
// without this every test here would draw the phone's sheet.
beforeEach(() => {
  stubViewport(1300);
});

// Named per deck: "Deck options" said the same thing for every tile on the
// page, so a reader tabbing the grid heard one label repeated as many times as
// there were decks.
const trigger = (deckName = "Atraxa") =>
  screen.getByRole("button", { name: `Actions for ${deckName}` });

describe("DeckCardOverflow", () => {
  it("the dropdown closes on Escape, from the rows or a step, and focus goes back to the ⋯", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="header" />);
    for (const step of [null, "Delete"]) {
      fireEvent.click(trigger());
      if (step) fireEvent.click(screen.getByRole("button", { name: step }));
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(trigger().getAttribute("aria-expanded")).toBe("false");
      expect(document.activeElement).toBe(trigger());
    }
    // Under a dialog, the key is the dialog's.
    fireEvent.click(trigger());
    const over = document.body.appendChild(document.createElement("div"));
    over.setAttribute("role", "dialog");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    over.remove();
  });

  it("closes the whole menu on the press, and hands the move to the view", () => {
    // Hugh's call, 2026-09-13 (errata E21): the act is finished, so the panel
    // that performed it goes. Design had it return to the menu with the Move
    // row as the receipt. And it goes ON THE PRESS (H24): the view moves the
    // deck optimistically, so there is no round trip to wait for here.
    const onMove = vi.fn();
    render(
      <DeckCardOverflow
        deckId="d1"
        deckName="Atraxa"
        built={99}
        placement="tile" move={{ folders: [{ id: "f1", name: "Cube night" }], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: onMove, keepsFocus: true, closeAfterCreate: null }}
      />,
    );
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /^Move / }));
    fireEvent.click(screen.getByRole("button", { name: "Cube night" }));
    // Synchronously: nothing here is awaited.
    expect(onMove).toHaveBeenCalledWith({ id: "f1", name: "Cube night" });
    expect(screen.queryByRole("button", { name: /^Move / })).toBeNull();
    expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
  });

  // The notice mark, the To buy figure and the next tiles' ⋯ are z-10 and later in the DOM, so an open menu left at
  // z-10 had them painted over it (Hugh, 2026-12-22). Under z-20, so the Sort menu still opens over it.
  it("rises above the tiles' z-10 marks while open, and settles back when closed", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" />);
    const wrapper = trigger().parentElement!;
    expect(wrapper).toHaveClass("z-10");
    fireEvent.click(trigger());
    expect(wrapper).toHaveClass("z-[15]");
    expect(wrapper).not.toHaveClass("z-10");
    fireEvent.click(trigger());
    expect(wrapper).toHaveClass("z-10");
  });

  // Copilot round 1 on #2060: a capped FLEX column shrinks its 38px rows toward their text before it
  // scrolls. The menu's scroller is a block, so every row keeps 38px and the list scrolls instead.
  it("scrolls the menu's rows in a block, never a flex column that would shrink them", () => {
    render(
      <DeckCardOverflow
        deckId="d1"
        deckName="Atraxa"
        built={99}
        placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }}
      />,
    );
    fireEvent.click(trigger());
    const row = screen.getByRole("button", { name: "Rename" });
    const scroller = row.closest<HTMLElement>("[data-menu-scroller]")!;
    expect(scroller.className).toContain("overflow-y-auto");
    expect(scroller.className).toContain("min-h-0");
    expect(scroller.className.split(/\s+/)).not.toContain("flex");
    for (const g of Array.from(scroller.querySelectorAll("[data-menu-group]"))) {
      expect(g.className.split(/\s+/)).not.toContain("flex");
      for (const r of Array.from(g.children)) expect(r.className.split(/\s+/)).toContain("h-[38px]");
    }
  });

  it("names the deck's current shelf on the Move row", () => {
    render(
      <DeckCardOverflow
        deckId="d1"
        deckName="Atraxa"
        built={99}
        placement="tile" move={{ folders: [{ id: "f1", name: "Cube night" }], folderId: "f1", folderName: "Cube night", onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }}
      />,
    );
    fireEvent.click(trigger());
    expect(screen.getByRole("button", { name: /Currently filed under Cube night/ }))
      .toHaveTextContent("Move · Cube night");
  });

  it("says Unfiled when the deck is on no shelf", () => {
    render(
      <DeckCardOverflow
        deckId="d1"
        deckName="Atraxa"
        built={99}
        placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }}
      />,
    );
    fireEvent.click(trigger());
    expect(screen.getByRole("button", { name: /Currently filed under Unfiled/ }))
      .toBeInTheDocument();
  });

  // ARIA defines aria-haspopup="true" as equivalent to "menu", and every other
  // value names a pattern this panel does not implement either. Its rename mode
  // is a form, not a list of actions, so no value is honest here.
  it("claims no popup pattern it does not implement", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }} />);
    expect(trigger()).not.toHaveAttribute("aria-haspopup");
  });

  it("points aria-controls at the panel only while it is open", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }} />);
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).not.toHaveAttribute("aria-controls");

    fireEvent.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    const id = trigger().getAttribute("aria-controls");
    expect(id).toBeTruthy();
    expect(document.getElementById(id as string)).toBeInTheDocument();
  });

  // Every deck card renders one of these, so two on a page must not collide.
  it("gives each instance its own panel id", () => {
    render(
      <>
        <DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }} />
        <DeckCardOverflow deckId="d2" deckName="Krenko" built={99} placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }} />
      </>,
    );
    fireEvent.click(trigger("Atraxa"));
    fireEvent.click(trigger("Krenko"));
    const ids = [trigger("Atraxa"), trigger("Krenko")].map((t) =>
      t.getAttribute("aria-controls"),
    );
    expect(new Set(ids).size).toBe(2);
  });
});

describe("DeckCardOverflow — THE PLATE on phone", () => {
  // The round's one accessibility fix, and it ships in the same change that
  // creates the exposure. This control was bare at 44px by ruling — "the drawn
  // plate is desktop-only" — and what made that safe was the top scrim veiling
  // the crop beneath it. That scrim is gone from this tile, so the glyph would be
  // `var(--fg)` on an unmodified crop.
  it("draws the 26px plate inside the 44px target, at both widths", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }} />);
    const button = screen.getByRole("button");
    // Target unchanged: 44 on a phone, 26 from `sm:` up, where the plate fills it.
    expect(button.className).toContain("h-[44px]");
    expect(button.className).toContain("sm:h-[26px]");
    expect(button.className).toContain("bg-transparent");

    const plate = button.firstElementChild as HTMLElement;
    expect(plate.className).toContain("h-[26px]");
    expect(plate.className).toContain("rounded-[7px]");
    expect(plate.className).toContain("bg-[color:var(--bg)]");
    expect(plate.className).toContain("border-[color:var(--border-strong)]");
    expect(plate.textContent).toBe("…");
  });
});

// Matched by prefix on both carriers, for the reason `create-deck-redirect.test.tsx`
// gives: Next has moved the redirect target between `message` and `digest` across
// versions, so an exact-equality check would stop matching on the next move and
// fail this file for the wrong reason.
function isRedirect(value: unknown) {
  if (!(value instanceof Error)) return false;
  const digest = (value as { digest?: unknown }).digest;
  return (
    value.message.startsWith("NEXT_REDIRECT") ||
    (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))
  );
}

// Rethrowing is the behaviour under test, and the rethrow escapes the transition:
// in the app Next's router catches it and navigates, but nothing here does, so
// jsdom reports it as an uncaught error and vitest fails the file. Swallow it —
// the assertion below is about what the pane painted, not about who catches it.
function swallowRedirect(event: ErrorEvent | PromiseRejectionEvent) {
  const value = "reason" in event ? event.reason : event.error;
  if (isRedirect(value)) event.preventDefault();
}

describe("DeckCardOverflow — the delete confirm", () => {
  function open(name = "Atraxa") {
    render(
      <DeckCardOverflow
        deckId="d1"
        deckName={name}
        built={99}
        placement="tile" move={{ folders: [], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null }}
      />,
    );
    fireEvent.click(trigger(name));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  }

  // The whole point of the change: the destructive act is now described before
  // it happens, in the app's own chrome, rather than by a browser string.
  it("asks in the panel and deletes nothing yet", () => {
    deleteDeck.mockReset();
    open();
    expect(screen.getByText("Delete “Atraxa”?")).toBeInTheDocument();
    expect(
      screen.getByText(
        refreshCopy.decks.del.body,
      ),
    ).toBeInTheDocument();
    expect(deleteDeck).not.toHaveBeenCalled();
  });

  // Copilot round 1 on #2060: scrolling the whole pane to reach its buttons hid the heading, which
  // is the one line naming WHICH deck goes. The heading stays outside the pane's scrolling body.
  it("keeps the deck's name above the confirm's scrolling body", () => {
    open();
    const heading = screen.getByText("Delete “Atraxa”?");
    expect(heading.closest(".overflow-y-auto")).toBeNull();
    const body = screen.getByRole("button", { name: refreshCopy.decks.del.confirm }).closest(".overflow-y-auto");
    expect(body).not.toBeNull();
    expect(body!.className).toContain("min-h-0");
    expect(body!.contains(heading)).toBe(false);
    expect(heading.className).toContain("shrink-0");
  });

  it("returns to the menu on Keep it, having deleted nothing", () => {
    deleteDeck.mockReset();
    open();
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.del.cancel }));
    expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument();
    expect(screen.queryByText("Delete “Atraxa”?")).toBeNull();
    expect(deleteDeck).not.toHaveBeenCalled();
  });

  // Entering the mode replaces the focused menu row, and this panel is not a
  // `dialog` and traps nothing — so a reader dropped on <body> here resumes at
  // the top of the DOCUMENT, with both buttons reachable only by tabbing the
  // whole page. `deck-move-mode.tsx` solves the same case the same way.
  it("puts focus in the pane, on the button that changes nothing", () => {
    deleteDeck.mockReset();
    open();
    expect(screen.getByRole("button", { name: refreshCopy.decks.del.cancel })).toHaveFocus();
  });

  // And hands it back, because the pane unmounts holding it.
  it("returns focus to the row that was pressed", async () => {
    deleteDeck.mockReset();
    open();
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.del.cancel }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Delete" })).toHaveFocus(),
    );
  });

  it("deletes the deck it named on Delete deck", async () => {
    deleteDeck.mockReset();
    deleteDeck.mockResolvedValue(undefined);
    open();
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.del.confirm }));
    await waitFor(() => expect(deleteDeck).toHaveBeenCalledWith("d1"));
  });

  // `window.confirm` had no error path at all: a throwing `deleteDeck` left the
  // menu sitting there having reported nothing.
  it("names an outage rather than reporting nothing", async () => {
    deleteDeck.mockReset();
    deleteDeck.mockRejectedValue(new Error("boom"));
    open();
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.del.confirm }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(refreshCopy.decks.del.failed);
    // Re-enabled, because the reader's only move is to try again. Awaited rather
    // than read in the alert's own tick: `setError` runs inside the transition,
    // so the alert can commit while `pending` is still true — and while it is,
    // the confirm is still aria-busy, so waiting for it is the honest read.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: refreshCopy.decks.del.confirm })).not.toHaveAttribute("aria-disabled"),
    );
  });

  // The pane's `pending` and `inFlight` guard the PANE, and a pane that has been
  // unmounted guards nothing. The ⋯ trigger sits outside the panel and stays
  // reachable by Shift+Tab and by pointer, so without a busy flag held ABOVE the
  // pane, toggling the panel mid-request resets the guard and a reopened menu
  // submits the same delete a second time.
  it("refuses to close the panel while a delete is in flight", async () => {
    deleteDeck.mockReset();
    // Never settles: the window under test is exactly the time the action is
    // outstanding, so a resolved mock would close it before the assertion.
    deleteDeck.mockImplementation(() => new Promise(() => {}));
    open();
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.del.confirm }));
    await waitFor(() => expect(deleteDeck).toHaveBeenCalledTimes(1));

    fireEvent.click(trigger());
    // Still the pane, not the menu and not a closed panel.
    expect(screen.getByText("Delete “Atraxa”?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();

    // And the second submit a reopened menu would have offered never happens:
    // pressing the trigger twice more leaves the pane standing, so the Delete
    // row that would start a second request is never on screen to press.
    fireEvent.click(trigger());
    fireEvent.click(trigger());
    expect(screen.getByText("Delete “Atraxa”?")).toBeInTheDocument();
    expect(deleteDeck).toHaveBeenCalledTimes(1);
  });

  // THE TRAP. `deleteDeck` ends in `redirect()`, which signals BY THROWING, and
  // the throw arrives in the pane's catch before the router navigates. A bare
  // catch reports a failure over a deletion that succeeded.
  it("does not report a failure when the action redirects", async () => {
    deleteDeck.mockReset();
    // Next's own error, caught from its own `redirect`, never a hand-built one:
    // `unstable_rethrow` matches on the digest's internal shape, and a synthetic
    // `NEXT_REDIRECT;/decks` is NOT recognised — the first version of this test
    // used one, and it failed, which is the only reason the fixture is real.
    let thrown: unknown;
    try {
      redirect("/decks");
    } catch (err) {
      thrown = err;
    }
    deleteDeck.mockRejectedValue(thrown);
    window.addEventListener("unhandledrejection", swallowRedirect);
    window.addEventListener("error", swallowRedirect);
    try {
      open();
      fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.del.confirm }));
      await waitFor(() => expect(deleteDeck).toHaveBeenCalledWith("d1"));
      // Settle the rejection before asserting the absence, or the assertion runs
      // before the catch it is about.
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByRole("alert")).toBeNull();
    } finally {
      window.removeEventListener("unhandledrejection", swallowRedirect);
      window.removeEventListener("error", swallowRedirect);
    }
  });
});

describe("DeckCardOverflow — in the deck page's header", () => {
  it("carries Delete only: Update and Rename are the header's own controls, and Move is the list's", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="header" />);
    fireEvent.click(trigger());
    const panel = trigger().parentElement!.querySelector('[id]')!;
    const rows = Array.from(panel.querySelectorAll("a, button")).map((el) => el.textContent);
    expect(rows).toEqual(["Delete"]);
  });

  it("is flowed in the header at its button size, not pinned to a tile's corner", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="header" />);
    expect(trigger().parentElement!.className).toBe("relative");
    expect(trigger().className).toMatch(/\bh-\[44px\].*\bmd:h-\[32px\]/);
  });

  it("deletes the deck through the same confirm the tile uses", async () => {
    deleteDeck.mockReset();
    deleteDeck.mockResolvedValue(undefined);
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="header" />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByText("Delete “Atraxa”?")).toBeInTheDocument();
    expect(deleteDeck).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("button", { name: /^Delete/ }).at(-1)!);
    await waitFor(() => expect(deleteDeck).toHaveBeenCalledWith("d1"));
  });
});

describe("DeckCardOverflow · Export", () => {
  const read = {
    ok: true as const,
    deckName: "Atraxa Counters",
    commanderName: "Atraxa, Praetors' Voice",
    partnerName: null,
    commanderPrinting: {},
    partnerPrinting: null,
    decklistCards: [{ name: "Sol Ring", quantity: 1 }],
  };

  it("reads the deck's export on the press and opens the deck page's own dialog", async () => {
    readDeckExport.mockResolvedValueOnce(read);
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa Counters" built={99} placement="tile" />);
    fireEvent.click(trigger("Atraxa Counters"));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(readDeckExport).toHaveBeenCalledWith("d1");
    const dialog = await screen.findByRole("dialog", { name: exportDialogCopy.title });
    // In a portal on the body, so a transformed tile cannot pin the fixed overlay to itself.
    expect(trigger("Atraxa Counters").parentElement!.contains(dialog)).toBe(false);
    expect(dialog.textContent).toContain("Sol Ring");
    // The menu closed behind it.
    expect(screen.queryByRole("button", { name: "Rename" })).toBeNull();
  });

  it("keeps the menu open and says so when the read fails", async () => {
    readDeckExport.mockResolvedValueOnce({ ok: false });
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa Counters" built={99} placement="tile" />);
    fireEvent.click(trigger("Atraxa Counters"));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    await screen.findByRole("button", { name: refreshCopy.decks.menu.exportFailed });
    expect(screen.queryByRole("dialog", { name: exportDialogCopy.title })).toBeNull();
  });

  it("holds the menu's other rows while the read is in flight, and returns focus to the ⋯ button on close", async () => {
    let land!: (r: typeof read) => void;
    readDeckExport.mockReturnValueOnce(new Promise((resolve) => { land = resolve; }));
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa Counters" built={99} placement="tile" />);
    fireEvent.click(trigger("Atraxa Counters"));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    // Rename and Delete wait: a pane opened now would close under the reader when the export lands.
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Rename" })).toHaveProperty("disabled", true);
    land(read);
    const dialog = await screen.findByRole("dialog", { name: exportDialogCopy.title });
    // The dialog is in the document before its effects run, and its Escape listener is one of them: an empty act
    // flushes them, or the key lands before anything listens for it (about one run in three).
    await act(async () => {});
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: exportDialogCopy.title })).toBeNull());
    expect(document.activeElement).toBe(trigger("Atraxa Counters"));
  });

  it.each([["the older read lands first", [0, 1]], ["the newer read lands first", [1, 0]]] as const)(
    "opens one dialog, the newest press's, when two tiles export at once (%s)",
    async (_, order) => {
      const lands: ((r: typeof read) => void)[] = [];
      readDeckExport.mockImplementation(() => new Promise((resolve) => void lands.push(resolve)));
      render(
        <>
          <DeckCardOverflow deckId="d1" deckName="Atraxa Counters" built={99} placement="tile" />
          <DeckCardOverflow deckId="d2" deckName="Kenrith Politics" built={99} placement="tile" />
        </>,
      );
      fireEvent.click(trigger("Atraxa Counters"));
      fireEvent.click(screen.getByRole("button", { name: "Export" }));
      fireEvent.click(trigger("Kenrith Politics"));
      fireEvent.click(screen.getAllByRole("button", { name: "Export" })[1]);
      const reads = [read, { ...read, deckName: "Kenrith Politics", decklistCards: [{ name: "Arcane Signet", quantity: 1 }] }];
      for (const i of order) await act(async () => lands[i](reads[i]));
      const dialogs = await screen.findAllByRole("dialog", { name: exportDialogCopy.title });
      expect(dialogs).toHaveLength(1);
      expect(dialogs[0].textContent).toContain("Arcane Signet");
      readDeckExport.mockReset();
    },
  );

  it("is absent from the deck header's menu, which has its own Export button", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa Counters" built={99} placement="header" />);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Atraxa Counters" }));
    expect(screen.queryByRole("button", { name: "Export" })).toBeNull();
  });
});

describe("DeckCardOverflow — the phone's sheet", () => {
  beforeEach(() => {
    stubViewport(390);
  });
  const move = { folders: [{ id: "f1", name: "Cube night" }], folderId: null, folderName: null, onCreateFolder: () => {}, onMove: () => {}, keepsFocus: true, closeAfterCreate: null };

  it("opens a modal sheet named by the deck, with the commander under it", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" commanderName="Atraxa, Praetors' Voice" built={99} placement="tile" move={move} />);
    fireEvent.click(trigger());
    const sheet = screen.getByRole("dialog", { name: "Atraxa" });
    expect(sheet).toHaveAttribute("aria-modal", "true");
    expect(sheet.textContent).toContain("Atraxa, Praetors' Voice");
    // The ⋯ keeps pointing at what it opened.
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(trigger().getAttribute("aria-controls")!)).toBe(sheet);
  });

  it("draws the rows in three groups, Delete alone and last", () => {
    render(
      <DeckCardOverflow
        deckId="d1" deckName="Atraxa" built={99} placement="tile" move={move} onAmong={() => {}}
        wishlist={{ kept: false }}
      />,
    );
    fireEvent.click(trigger());
    const sheet = screen.getByRole("dialog", { name: "Atraxa" });
    const groups = Array.from(sheet.querySelectorAll("[data-menu-group]")).map((g) =>
      Array.from(g.querySelectorAll("[data-sheet-row]")).length,
    );
    expect(groups).toHaveLength(3);
    expect(groups[2]).toBe(1);
    expect(sheet.querySelectorAll('[role="separator"]')).toHaveLength(2);
    const rows = Array.from(sheet.querySelectorAll("[data-sheet-row]"));
    expect(rows.at(-1)!.textContent).toBe(refreshCopy.decks.menu.delete);
  });

  it("steps into Move and back to the rows, focus on the row that opened it", async () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={move} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /^Move / }));
    expect(screen.getByRole("dialog", { name: folderCopy.move.heading })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.menu.backToActions }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Move / })).toHaveFocus());
    expect(screen.getByRole("dialog", { name: "Atraxa" })).toBeInTheDocument();
  });

  it("steps back to the rows from Rename's Cancel, rather than closing the sheet", async () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={move} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.menu.rename }));
    fireEvent.click(screen.getByRole("button", { name: renameCopy.cancel }));
    await waitFor(() => expect(screen.getByRole("button", { name: refreshCopy.decks.menu.rename })).toHaveFocus());
    expect(screen.getByRole("dialog", { name: "Atraxa" })).toBeInTheDocument();
  });

  it("asks before a delete in the sheet, with the deck named in the step's head", () => {
    deleteDeck.mockReset();
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={move} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: refreshCopy.decks.menu.delete }));
    expect(screen.getByRole("dialog", { name: refreshCopy.decks.del.heading("Atraxa") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: refreshCopy.decks.del.cancel })).toHaveFocus();
    expect(deleteDeck).not.toHaveBeenCalled();
  });

  it("closes on Escape and hands focus back to the ⋯", async () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="tile" move={move} />);
    fireEvent.click(trigger());
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger()).toHaveFocus();
  });

  it("uses the same sheet in the deck page's header", () => {
    render(<DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="header" />);
    fireEvent.click(trigger());
    const sheet = screen.getByRole("dialog", { name: "Atraxa" });
    expect(Array.from(sheet.querySelectorAll("[data-sheet-row]")).map((r) => r.textContent)).toEqual(["Delete"]);
  });
});
