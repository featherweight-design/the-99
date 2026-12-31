// The create page's two readings: today's, byte for byte, and the one a Help me choose result's
// press brings the player to (HANDOFF §6), whose every way back leads to those results and whose
// create carries the answers to the fill.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { avail, heldBy } from "../commanders/availability-fixture";
import { availabilityCopy } from "../../lib/copy/availability";
import { describe, expect, it, vi } from "vitest";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { helpMeChooseCopy } from "../../lib/copy/help-me-choose";
import { createPreFilledCopy, renameCopy } from "../../lib/copy/decks-builder";

const createDeck = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../app/decks/actions", () => ({ createDeck }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const { CreatePreFilled } = await import("./create-pre-filled");

const COMMANDER = "0000aaaa-0000-4000-8000-00000000000c";
const base = { oracleId: COMMANDER, name: "Gishath, Sun's Avatar", typeLine: "Legendary Creature", colorIdentity: ["R", "G", "W"], imageUri: null };
const RESULTS = "/decks/new/choose?t=dinosaurs&b=150&v=results";
const handOff = (drawBlock = true) => ({
  answers: { themes: [{ slug: "dinosaurs", label: "Dinosaurs", pct: 91 }], card: null, cardUnread: false, themeJoin: "all" as const, sets: [], pool: "any" as const, budgetDollars: 150, bracket: null },
  create: { themes: ["Dinosaurs"], cardOracleId: null, budgetDollars: 150, bracket: null, bracketBuys: false },
  resultsHref: RESULTS,
  changeHref: "/decks/new/choose?t=dinosaurs&b=150",
  drawBlock,
});

describe("CreatePreFilled", () => {
  it("is today's page when no result brought the player here", () => {
    render(<CreatePreFilled {...base} />);
    expect(screen.getByText("‹ Commanders · Gishath, Sun's Avatar").getAttribute("href")).toBe("/decks/new");
    expect(screen.getByRole("link", { name: createPreFilledCopy.backAria }).getAttribute("href")).toBe("/decks/new");
    expect(screen.getByText(createPreFilledCopy.changeCommander).closest("a")!.getAttribute("href")).toBe("/decks/new");
    expect(screen.getByText(createPreFilledCopy.subPhone)).toBeTruthy();
    expect(screen.getByText(createPreFilledCopy.sub)).toBeTruthy();
    expect(screen.queryByTestId("hand-off-answers")).toBeNull();
  });

  it("sends every way back to the results, and says the deck is built from the answers", () => {
    render(<CreatePreFilled {...base} handOff={handOff()} />);
    expect(screen.getByText(helpMeChooseCopy.handOff.back).getAttribute("href")).toBe(RESULTS);
    // The phone's chevron (spoken) and the ghost button (read) both name the results.
    const backs = screen.getAllByRole("link", { name: helpMeChooseCopy.handOff.backAria });
    expect(backs).toHaveLength(2);
    for (const b of backs) expect(b.getAttribute("href")).toBe(RESULTS);
    expect(screen.getByText(helpMeChooseCopy.handOff.subPhone)).toBeTruthy();
    expect(screen.getByText(helpMeChooseCopy.handOff.sub)).toBeTruthy();
    expect(screen.getByTestId("hand-off-answers")).toBeTruthy();
  });

  it("puts the answers block after the identity row and before the deck name", () => {
    render(<CreatePreFilled {...base} handOff={handOff()} />);
    const block = screen.getByTestId("hand-off-answers");
    const label = screen.getByText(renameCopy.fieldAria);
    const identity = screen.getByText(createPreFilledCopy.colorIdentity);
    expect(identity.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws no block when nothing but colors or words was asked", () => {
    render(<CreatePreFilled {...base} handOff={handOff(false)} />);
    expect(screen.queryByTestId("hand-off-answers")).toBeNull();
  });

  it("hands the answers to the create", async () => {
    render(<CreatePreFilled {...base} handOff={handOff()} />);
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Stompy" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Stompy", undefined, null, handOff().create, "free");
  });

  it("marks the free build and creates with it, as today", async () => {
    createDeck.mockClear();
    render(<CreatePreFilled {...base} />);
    const group = screen.getByRole("radiogroup", { name: guidedBuildCopy.choice.label });
    expect((screen.getByRole("radio", { name: /Free build/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: /Just the commander/ }) as HTMLInputElement).checked).toBe(false);
    expect(group.querySelectorAll("input[type=radio]")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Stompy" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Stompy", undefined, null, null, "free");
  });

  it("creates the commander alone when Just the commander is chosen", async () => {
    createDeck.mockClear();
    render(<CreatePreFilled {...base} />);
    fireEvent.click(screen.getByRole("radio", { name: /Just the commander/ }));
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Blank" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Blank", undefined, null, null, "empty");
  });

  it("draws the picks the commander page carried, says each option keeps them, and links back", () => {
    const picks = [
      { oracleId: "0000aaaa-0000-4000-8000-0000000000a1", name: "Sol Ring", imageUri: null, owned: true, availability: null },
      { oracleId: "0000aaaa-0000-4000-8000-0000000000a2", name: "Arcane Signet", imageUri: null, owned: false, availability: null },
    ];
    render(<CreatePreFilled {...base} selectedOracleIds={picks.map((p) => p.oracleId)} picks={picks} commanderHref="/commanders/gishath" />);
    const block = screen.getByTestId("build-picks");
    expect(block.textContent).toContain("Your picks · 2");
    expect(block.textContent).toContain("Sol Ring");
    expect(block.textContent).toContain(guidedBuildCopy.choice.picks.buy);
    expect(block.textContent).toContain(guidedBuildCopy.choice.picks.kept);
    expect(screen.getByRole("link", { name: "Change on Gishath’s page" }).getAttribute("href")).toBe("/commanders/gishath");
    expect(screen.getByRole("radio", { name: /Just the commander/ }).closest("label")!.textContent).toContain("your 2 picks, and 97 empty slots");
  });

  it("draws a held pick's capacity chip without naming the deck (commander page R2, C4)", () => {
    const picks = [
      { oracleId: "0000aaaa-0000-4000-8000-0000000000a1", name: "Sol Ring", imageUri: null, owned: true, availability: heldBy("Elves") },
      { oracleId: "0000aaaa-0000-4000-8000-0000000000a2", name: "Arcane Signet", imageUri: null, owned: true, availability: avail("free") },
    ];
    render(<CreatePreFilled {...base} selectedOracleIds={picks.map((p) => p.oracleId)} picks={picks} commanderHref="/commanders/gishath" />);
    const block = screen.getByTestId("build-picks");
    const items = block.querySelectorAll("li");
    expect(items[0].textContent).toContain(availabilityCopy.marker.hard);
    expect(items[0].textContent).not.toContain("Elves");
    expect(items[1].textContent).not.toContain(availabilityCopy.marker.hard);
  });

  const many = (n: number) => Array.from({ length: n }, (_, i) => ({
    oracleId: `0000aaaa-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`, name: `Card ${i}`, imageUri: null, owned: true, availability: null,
  }));

  it("shows one row of picks and opens the rest on a press, with no press when a row holds them all", () => {
    const { unmount } = render(<CreatePreFilled {...base} picks={many(6)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Show all 6 cards" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: strategyIdeasCopy.showFewer, expanded: true }));
    expect(screen.getByRole("button", { name: "Show all 6 cards", expanded: false })).toBeTruthy();
    unmount();
    render(<CreatePreFilled {...base} picks={many(4)} />);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("measures the row, so a wide screen offers the press only past what its row holds", () => {
    const width = vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(784);
    try {
      const { unmount } = render(<CreatePreFilled {...base} picks={many(11)} />);
      expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
      unmount();
      render(<CreatePreFilled {...base} picks={many(12)} />);
      expect(screen.getByRole("button", { name: "Show all 12 cards" })).toBeTruthy();
    } finally {
      width.mockRestore();
    }
  });

  it("names the strategy the picks belong to, says what each build does with it, and creates with its cards", async () => {
    createDeck.mockClear();
    const picks = many(6);
    const ids = picks.map((p) => p.oracleId);
    render(<CreatePreFilled {...base} selectedOracleIds={ids} picks={picks} strategy={{ id: "walkers", name: "Walkers from the yard", cardIds: ids }} />);
    const block = screen.getByTestId("build-picks");
    expect(block.textContent).toContain(guidedBuildCopy.choice.withStrategy.label);
    expect(block.textContent).toContain("Walkers from the yard");
    expect(block.textContent).not.toContain(guidedBuildCopy.choice.picks.label(6));
    expect(screen.getByRole("radio", { name: /Free build/ }).closest("label")!.textContent).toContain("Its 6 cards, then we fill");
    expect(screen.getByRole("radio", { name: /Just the commander/ }).closest("label")!.textContent).toContain("Gishath, its 6 cards, and 93 empty slots");
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Walkers" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Walkers", ids, null, null, "free");
  });

  it("draws no picks block without picks", () => {
    render(<CreatePreFilled {...base} />);
    expect(screen.queryByTestId("build-picks")).toBeNull();
  });

  it("sends no answers when Just the commander is chosen on the hand-off: no fill runs to read them", async () => {
    createDeck.mockClear();
    render(<CreatePreFilled {...base} handOff={handOff()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Just the commander/ }));
    fireEvent.change(screen.getByLabelText(renameCopy.fieldAria), { target: { value: "Blank" } });
    await act(async () => fireEvent.submit(screen.getByLabelText(renameCopy.fieldAria).closest("form")!));
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Blank", undefined, null, null, "empty");
  });
});
