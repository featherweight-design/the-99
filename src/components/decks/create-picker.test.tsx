// The phone layering rule (#177): the shell tab bar owns the true bottom edge
// at z-40, so a route dock pinned to `bottom-0` at a lower z is drawn over.
// jsdom lays nothing out, so these assert the two halves of the rule that
// survive without layout — where the footer is pinned, and that the scrolling
// column reserves the footer's height rather than assuming a constant. The
// clearance itself is measured at runtime by `scripts/probe-bottom.mjs`.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { preconsCopy } from "../../lib/copy/precons";
import { helpMeChooseHistoryCopy } from "../../lib/copy/help-me-choose-history";
import { helpMeChooseCopy } from "../../lib/copy/help-me-choose";

vi.mock("../../app/decks/actions", () => ({ createDeck: vi.fn() }));
// The Guided row's per-pick read (new deck build choice N6): each test says what it answers.
vi.mock("../../app/decks/guided-actions", () => ({ guidedOfferAction: vi.fn() }));
// Partial, not a bare stub: the component imports `unstable_rethrow` from this
// module, and a stub that omits it hands the catch path an undefined to call.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

// Partial: only `reveal` is stubbed; the rest of the module stays real.
vi.mock("../../lib/ui/reveal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/ui/reveal")>()),
  reveal: vi.fn(() => () => {}),
}));
const { reveal } = await import("../../lib/ui/reveal");

const { CreatePicker } = await import("./create-picker");
const { createDeck } = await import("../../app/decks/actions");
const { guidedOfferAction } = await import("../../app/decks/guided-actions");

// jsdom implements no layout and ships no scrollIntoView. Patched only when missing, so a real
// implementation is never masked.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

const commanders = [
  {
    oracleId: "oracle-1",
    name: "Greta, Sweettooth Scourge",
    colorIdentity: ["B", "G"],
    imageUri: null,
    oracleText: null,
    typeLine: "Legendary Creature — Human",
    poolCount: 42,
  },
];

describe("CreatePicker — phone bottom stack", () => {
  it("pins the footer above the tab bar, not on the bottom edge", () => {
    render(<CreatePicker legalCommanders={commanders} />);
    const footer = screen.getByTestId("create-picker-dock");

    expect(footer).toHaveClass("bottom-[var(--tabbar-h)]");
    expect(footer).not.toHaveClass("bottom-0");
    expect(screen.getAllByRole("button", { name: /create deck/i }).some((b) =>
      footer?.contains(b),
    )).toBe(true);
  });

  it("reserves the footer's measured height under the commander list", () => {
    const { container } = render(<CreatePicker legalCommanders={commanders} />);
    const column = container.querySelector(".pb-\\[var\\(--picker-reserve\\)\\]");

    expect(column).not.toBeNull();
    // Nothing has been measured in jsdom, so the reserve is the breathing room
    // alone. The point of the assertion is that the value is a variable.
    expect((column as HTMLElement).style.getPropertyValue("--picker-reserve")).toBe("12px");
  });

  it("carries only the summary and the button, so its height cannot move under a thumb", () => {
    const { container } = render(<CreatePicker legalCommanders={commanders} />);
    const footer = screen.getByTestId("create-picker-dock");

    expect(footer).toHaveTextContent(addPanelCopy.createPicker.dockSummaryEmpty);
    // The name field is the thing that used to live here. It belongs to the
    // scrolling flow now — in the dock it would resize on selection.
    expect(footer.querySelector("#picker-deck-name-mobile")).toBeNull();
    expect(container.querySelector("#picker-deck-name-mobile")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Greta/ }));
    expect(footer).toHaveTextContent(
      addPanelCopy.createPicker.dockSummary("Greta, Sweettooth Scourge", "Golgari"),
    );
    expect(footer.querySelector("#picker-deck-name-mobile")).toBeNull();
  });

  it("puts the relocated name field above the list, which scrolls without end", () => {
    const { container } = render(<CreatePicker legalCommanders={commanders} />);
    const name = container.querySelector("#picker-deck-name-mobile") as HTMLElement;
    const list = container.querySelector("ul") as HTMLElement;

    expect(name.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("drops the relocated name field when there is no commander to name a deck after", () => {
    const { container } = render(<CreatePicker legalCommanders={[]} />);
    expect(container.querySelector("#picker-deck-name-mobile")).toBeNull();
  });
});

// `partnerNoneOwned` is a statement about the collection, not about the search:
// it says nobody the player owns can pair with this commander. Printing it over
// a query that simply matched nothing would tell a player they own no partner
// while the partner they own sits one typo away.
describe("CreatePicker — the partner list's empty state", () => {
  const pairable = [
    {
      oracleId: "oracle-a",
      name: "Ishai, Ojutai Dragonspeaker",
      colorIdentity: ["W", "U"],
      imageUri: null,
      oracleText: "Partner (You can have two commanders if both have partner.)",
      typeLine: "Legendary Creature — Human",
      poolCount: 3,
    },
    {
      oracleId: "oracle-b",
      name: "Bruse Tarl, Boorish Herder",
      colorIdentity: ["R", "W"],
      imageUri: null,
      oracleText: "Partner (You can have two commanders if both have partner.)",
      typeLine: "Legendary Creature — Human",
      poolCount: 2,
    },
  ];

  function enterPairingMode() {
    render(<CreatePicker legalCommanders={pairable} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Ishai/ })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /^Add a partner/ })[0]);
  }

  it("says nobody can pair only when the list is empty on its own terms", () => {
    render(
      <CreatePicker
        legalCommanders={[{ ...pairable[0], oracleText: "Partner—Father & son" }]}
      />,
    );
    fireEvent.click(screen.getAllByRole("button", { name: /Ishai/ })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /^Add a partner/ })[0]);

    // The slot's own caption says this too when the count is zero, so the
    // assertion is that it is said — not that it is said exactly once.
    expect(screen.getAllByText(/none of your commanders can pair/).length).toBeGreaterThan(0);
  });

  it("offers a Doctor's companion to a Time Lord Doctor, read off the Doctor's type line", () => {
    const doctor = {
      ...pairable[0], oracleId: "oracle-doctor", name: "The Tenth Doctor",
      oracleText: "Allons-y! — Whenever The Tenth Doctor attacks, ...", typeLine: "Legendary Creature — Time Lord Doctor",
    };
    const rose = {
      ...pairable[1], oracleId: "oracle-rose", name: "Rose Tyler",
      oracleText: "Doctor's companion (You can have two commanders if the other is the Doctor.)", typeLine: "Legendary Creature — Human",
    };
    render(<CreatePicker legalCommanders={[doctor, rose, pairable[0]]} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Tenth Doctor/ })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /^Add a partner/ })[0]);

    expect(screen.getAllByRole("button", { name: /Rose Tyler/ }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole("button", { name: /Ishai/ })).toHaveLength(0);
  });

  it("falls back to the ordinary no-match message when a query emptied the list", () => {
    enterPairingMode();
    fireEvent.change(screen.getAllByPlaceholderText(addPanelCopy.createPicker.searchPlaceholder)[0], {
      target: { value: "zzzznotacommander" },
    });

    expect(screen.getByText(/No commanders match/)).toBeInTheDocument();
    expect(screen.queryByText(/none of your commanders can pair/)).toBeNull();
  });
});

// The picker draws each candidate's card image, and every row here is a card the player
// OWNS — so both the art and the name are their copy's. `name` stays the oracle name on
// the row itself, because `canPair` matches a "Partner with" ability against it.
describe("CreatePicker — a renamed copy", () => {
  const renamed = [
    {
      oracleId: "oracle-sld",
      name: "Iroas, God of Victory",
      printedName: "Freya, Queen of the Valkyries",
      colorIdentity: ["R", "W"],
      imageUri: null,
      oracleText: null,
      typeLine: "Legendary Creature — Human",
      poolCount: 12,
    },
  ];

  it("lists the row under the name printed on the card", () => {
    render(<CreatePicker legalCommanders={renamed} />);

    expect(screen.getByText("Freya, Queen of the Valkyries")).toBeTruthy();
    expect(screen.queryByText("Iroas, God of Victory")).toBeNull();
  });

  it("finds it by either name", () => {
    render(<CreatePicker legalCommanders={renamed} />);
    const search = screen.getByRole("searchbox");

    fireEvent.change(search, { target: { value: "freya" } });
    expect(screen.getByText("Freya, Queen of the Valkyries")).toBeTruthy();

    // The oracle name is what a player who knows the card types.
    fireEvent.change(search, { target: { value: "iroas" } });
    expect(screen.getByText("Freya, Queen of the Valkyries")).toBeTruthy();
  });
});

describe("CreatePicker — Help me choose's door", () => {
  it("draws the door first in the list column, above the search, with the sub that offers it", () => {
    render(<CreatePicker legalCommanders={commanders} helpDoor />);
    const door = screen.getByTestId("help-me-choose-door");
    expect(door.parentElement!.firstElementChild).toBe(door);
    expect(screen.getByRole("link", { name: helpMeChooseCopy.door.cta }).getAttribute("href")).toBe("/decks/new/choose");
    expect(screen.getByText(addPanelCopy.createPicker.sub)).toBeTruthy();
  });

  it("adds the past-runs link to History only when the page says the player has a run", () => {
    const { unmount } = render(<CreatePicker legalCommanders={commanders} helpDoor />);
    expect(screen.queryByTestId("past-runs-link")).toBeNull();
    unmount();
    render(<CreatePicker legalCommanders={commanders} helpDoor pastRuns />);
    const links = screen.getAllByTestId("past-runs-link");
    // One per width (the wide one closes the sentence, the narrow one has its own line), both to History.
    expect(links).toHaveLength(2);
    // jsdom computes no styles, so pin the classes: a `max-md:` rule is emitted after `hidden` and would
    // show the in-sentence link on a phone as well.
    for (const l of links) expect(l.className).not.toMatch(/max-md:/);
    expect(links.filter((l) => /(^|\s)hidden(\s|$)/.test(l.className))).toHaveLength(1);
    expect(links.filter((l) => /md:hidden/.test(l.className))).toHaveLength(1);
    for (const l of links) {
      expect(l.getAttribute("href")).toBe("/decks/new/choose?v=history");
      expect(l.textContent).toBe(helpMeChooseHistoryCopy.doorLink);
    }
  });

  it("is never in the dock", () => {
    render(<CreatePicker legalCommanders={commanders} helpDoor />);
    expect(screen.getByTestId("create-picker-dock").querySelector("[data-testid='help-me-choose-door']")).toBeNull();
  });

  it("draws the precon door directly under Help me choose, and the sub offers both", () => {
    render(<CreatePicker legalCommanders={commanders} helpDoor preconDoor />);
    const help = screen.getByTestId("help-me-choose-door");
    expect(help.nextElementSibling).toBe(screen.getByTestId("precon-door"));
    expect(screen.getByRole("link", { name: preconsCopy.door.cta }).getAttribute("href")).toBe("/decks/precons?from=new");
    expect(screen.getByText(addPanelCopy.createPicker.subDoors)).toBeTruthy();
  });

  it("draws the precon door first when Help me choose is off", () => {
    render(<CreatePicker legalCommanders={commanders} preconDoor />);
    const door = screen.getByTestId("precon-door");
    expect(door.parentElement!.firstElementChild).toBe(door);
    expect(screen.getByText(addPanelCopy.createPicker.subPrecon)).toBeTruthy();
  });

  it("is drawn only when the page passes the flag, and the sub then makes no offer", () => {
    render(<CreatePicker legalCommanders={commanders} />);
    expect(screen.queryByTestId("help-me-choose-door")).toBeNull();
    expect(screen.getByText(addPanelCopy.createPicker.subAlone)).toBeTruthy();
  });
});

// One rule for a search field that picks from a list (DECK INPUT UX, Hugh 2026-10-12).
describe("CreatePicker — its search", () => {
  const two = [
    commanders[0],
    { ...commanders[0], oracleId: "oracle-2", name: "Atraxa, Praetors' Voice", colorIdentity: ["W", "U", "B", "G"] },
  ];

  it("keeps the search once a commander is picked, with the pick pressed among the matches", () => {
    render(<CreatePicker legalCommanders={two} />);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "greta" } });
    fireEvent.click(screen.getByRole("button", { name: /Greta, Sweettooth Scourge/, pressed: false }));
    expect(search).toHaveValue("greta");
    expect(screen.getByRole("button", { name: /Greta, Sweettooth Scourge/, pressed: true })).toBeTruthy();
    expect(screen.queryByText("Atraxa, Praetors' Voice")).toBeNull();
  });

  it("clears the search on Escape", () => {
    render(<CreatePicker legalCommanders={two} />);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "greta" } });
    fireEvent.keyDown(search, { key: "Escape" });
    expect(search).toHaveValue("");
  });
});

// On a phone the partner slot sits above the list, so a commander picked far down it drew "Add a
// partner" out of view. jsdom lays nothing out, so the slot's box is stubbed: where it is decides
// whether the pick brings it into view. The real geometry is `scripts/probe-partner-slot-in-view.mjs`.
describe("CreatePicker — a pick brings the partner slot into view", () => {
  const ishai = {
    oracleId: "oracle-a", name: "Ishai, Ojutai Dragonspeaker", colorIdentity: ["W", "U"], imageUri: null,
    oracleText: "Partner (You can have two commanders if both have partner.)", typeLine: "Legendary Creature — Human", poolCount: 3,
  };
  const tana = { ...ishai, oracleId: "oracle-b", name: "Tana, the Bloodsower", colorIdentity: ["R", "G"] };
  const lone = { ...commanders[0] };

  function slotAt(top: number) {
    const real = { rects: Element.prototype.getClientRects, box: Element.prototype.getBoundingClientRect };
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
      return (this.hasAttribute("data-partner-slot") ? [{}] : real.rects.call(this)) as unknown as DOMRectList;
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.hasAttribute("data-partner-slot")
        ? ({ top, bottom: top + 62 } as DOMRect)
        : real.box.call(this);
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(reveal).mockClear();
  });

  it("reveals the slot a pick draws above the window", () => {
    slotAt(-5000);
    render(<CreatePicker legalCommanders={[lone, ishai, tana]} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Ishai/ })[0]);

    expect(reveal).toHaveBeenCalledTimes(1);
    const [el, block] = vi.mocked(reveal).mock.calls[0];
    expect((el as Element).hasAttribute("data-partner-slot")).toBe(true);
    expect(block).toBe("center");
  });

  it("reveals the filled slot once the partner is picked from the list", () => {
    slotAt(-5000);
    render(<CreatePicker legalCommanders={[lone, ishai, tana]} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Ishai/ })[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /^Add a partner/ })[0]);
    vi.mocked(reveal).mockClear();
    fireEvent.click(screen.getAllByRole("button", { name: /Tana/ })[0]);

    expect(reveal).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone when the slot is already in view", () => {
    slotAt(200);
    render(<CreatePicker legalCommanders={[lone, ishai, tana]} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Ishai/ })[0]);

    expect(reveal).not.toHaveBeenCalled();
  });

  it("draws no slot, and reveals nothing, for a commander that cannot pair", () => {
    slotAt(-5000);
    render(<CreatePicker legalCommanders={[lone, ishai, tana]} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Greta/ })[0]);

    expect(reveal).not.toHaveBeenCalled();
  });
});

// design_handoff_the99_new_deck_build_choice: the commander page's three build rows on New deck.
describe("CreatePicker — how the deck is built", () => {
  const two = [
    commanders[0],
    { ...commanders[0], oracleId: "oracle-2", name: "Atraxa, Praetors' Voice", colorIdentity: ["W", "U", "B", "G"] },
  ];
  const allowance = { used: 0, limit: 3, reopensAt: null, nextAt: null, payments: true };
  const strategy = { key: "elves", label: "Elf tribal", blurb: "Elves go wide.", source: "edhrec", backingIds: ["oracle-9"], backing: [{ oracleId: "oracle-9", name: "Elvish Archdruid" }] };
  const ready = { strategies: [strategy], allowance } as never;
  const offerOn = { strategies: [], allowance } as never;
  const desktopCreate = () => screen.getAllByRole("button", { name: /create deck|next · strategy/i })[0];
  const pick = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name, pressed: false }));
  const nameIt = () => fireEvent.change(document.getElementById("picker-deck-name")!, { target: { value: "Sweet" } });

  afterEach(() => {
    vi.mocked(createDeck).mockReset();
    vi.mocked(guidedOfferAction).mockReset();
  });

  it("draws Free build and Just the commander with no Guided row when the offer is off, and builds the chosen kind", async () => {
    vi.mocked(createDeck).mockResolvedValue(undefined);
    render(<CreatePicker legalCommanders={two} />);
    pick(/Greta/);
    nameIt();
    expect(screen.getByRole("radio", { name: /Free build/ })).toBeChecked();
    expect(screen.queryByRole("radio", { name: /Guided build/ })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Just the commander/ }));
    fireEvent.click(desktopCreate());
    await waitFor(() => expect(createDeck).toHaveBeenCalledWith("oracle-1", "Sweet", [], null, null, "empty"));
    expect(guidedOfferAction).not.toHaveBeenCalled();
  });

  it("draws the Guided row busy, never selectable, while the picked commander's offer is on its way", async () => {
    let answer: (o: unknown) => void = () => {};
    vi.mocked(guidedOfferAction).mockImplementation(() => new Promise((r) => { answer = r as never; }));
    render(<CreatePicker legalCommanders={two} guided={offerOn} />);
    pick(/Greta/);
    const radio = screen.getByRole("radio", { name: /Guided build/ });
    expect(radio).toHaveAttribute("aria-busy", "true");
    expect(radio).toHaveAttribute("aria-disabled", "true");
    expect(radio).not.toBeDisabled();
    await waitFor(() => expect(guidedOfferAction).toHaveBeenCalledWith("oracle-1", null));
    // A press on the busy row is dropped, not held: once the offer lands the row is ready but unchosen.
    fireEvent.click(radio);
    await act(async () => { answer(ready); });
    const settled = screen.getByRole("radio", { name: /Guided build/ });
    expect(settled).not.toHaveAttribute("aria-busy");
    expect(settled).not.toBeChecked();
    expect(screen.getByRole("radio", { name: /Free build/ })).toBeChecked();
  });

  it("reads the offer once the pick settles, not for every row passed through", async () => {
    vi.mocked(guidedOfferAction).mockResolvedValue(null);
    render(<CreatePicker legalCommanders={two} guided={offerOn} />);
    pick(/Greta/);
    pick(/Atraxa/);
    await waitFor(() => expect(guidedOfferAction).toHaveBeenCalledWith("oracle-2", null));
    expect(guidedOfferAction).toHaveBeenCalledTimes(1);
  });

  it("opens the guided sheet on Next · Strategy rather than creating, and creates from its confirm", async () => {
    vi.mocked(guidedOfferAction).mockResolvedValue(ready);
    render(<CreatePicker legalCommanders={two} guided={offerOn} />);
    pick(/Greta/);
    nameIt();
    const guided = await screen.findByRole("radio", { name: /Guided build/ });
    await waitFor(() => expect(guided).not.toHaveAttribute("aria-busy"));
    fireEvent.click(guided);
    fireEvent.click(screen.getByRole("button", { name: /next · strategy/i }));
    expect(createDeck).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("drops a reply that answers an earlier pick", async () => {
    let answerFirst: (o: unknown) => void = () => {};
    vi.mocked(guidedOfferAction)
      .mockImplementationOnce(() => new Promise((r) => { answerFirst = r as never; }))
      .mockResolvedValueOnce(null);
    render(<CreatePicker legalCommanders={two} guided={offerOn} />);
    pick(/Greta/);
    await waitFor(() => expect(guidedOfferAction).toHaveBeenCalledTimes(1));
    pick(/Atraxa/);
    await waitFor(() => expect(screen.queryByRole("radio", { name: /Guided build/ })).toBeNull());
    await act(async () => { answerFirst(ready); });
    expect(screen.queryByRole("radio", { name: /Guided build/ })).toBeNull();
  });

  it("reads a Guided choice as the free build while a new pick's offer is on its way", async () => {
    vi.mocked(guidedOfferAction).mockResolvedValueOnce(ready).mockReturnValueOnce(new Promise(() => {}));
    render(<CreatePicker legalCommanders={two} guided={offerOn} />);
    pick(/Greta/);
    nameIt();
    const guided = await screen.findByRole("radio", { name: /Guided build/ });
    await waitFor(() => expect(guided).not.toHaveAttribute("aria-busy"));
    fireEvent.click(guided);
    expect(screen.getByRole("button", { name: /next · strategy/i })).toBeTruthy();
    pick(/Atraxa/);
    expect(screen.getByRole("radio", { name: /Free build/ })).toBeChecked();
    expect(screen.queryByRole("button", { name: /next · strategy/i })).toBeNull();
  });

  it("opens the build sheet from the phone dock, and shows a refused create inside it", async () => {
    vi.mocked(createDeck).mockRejectedValue(new Error("nope"));
    render(<CreatePicker legalCommanders={two} />);
    pick(/Greta/);
    nameIt();
    fireEvent.click(within(screen.getByTestId("create-picker-dock")).getByRole("button", { name: /create deck/i }));
    expect(createDeck).not.toHaveBeenCalled();
    const sheet = screen.getByRole("dialog");
    fireEvent.click(within(sheet).getByRole("button", { name: /create deck/i }));
    await waitFor(() => expect(createDeck).toHaveBeenCalledWith("oracle-1", "Sweet", [], null, null, "free"));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent(addPanelCopy.createPicker.failed);
  });
});
