// The hand-off's Bracket row with the bracket reach read (bracket reach PR 3b, Design R1b board C):
// pending, reached, short (one statement, and the create asks for the bracket it states), nothing
// reaches, and a failed read falling back to today's line.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HandOffReach } from "../../lib/intake/hand-off-reach";
import { createPreFilledCopy } from "../../lib/copy/decks-builder";

const createDeck = vi.hoisted(() => vi.fn(async () => {}));
const readReach = vi.hoisted(() => vi.fn());
vi.mock("../../app/decks/actions", () => ({ createDeck }));
vi.mock("../../app/decks/new/hand-off-actions", () => ({ handOffBracketReach: readReach }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const { CreatePreFilled } = await import("./create-pre-filled");

const COMMANDER = "0000aaaa-0000-4000-8000-00000000000c";
const base = { oracleId: COMMANDER, name: "Sai, Master Thopterist", typeLine: "Legendary Creature", colorIdentity: ["U"], imageUri: null };
const chip = (oracleId: string, name: string, owned = false, cents = 3200) =>
  ({ oracleId, name, imageUri: null, owned, held: null, price: { kind: "priced", cents } as const });
const handOff = (over: { pool?: "any" | "own"; budgetDollars?: number | null } = {}) => ({
  answers: {
    themes: [{ slug: "artifacts", label: "Artifacts", pct: 82 }], card: null, cardUnread: false, themeJoin: "all" as const,
    sets: [], pool: over.pool ?? "any" as const, budgetDollars: over.budgetDollars === undefined ? 150 : over.budgetDollars, bracket: 3 as const,
  },
  create: {
    themes: ["Artifacts"], cardOracleId: null, budgetDollars: over.budgetDollars === undefined ? 150 : over.budgetDollars,
    bracket: 3, bracketBuys: false, pool: over.pool ?? "any",
  },
  resultsHref: "/decks/new/choose?v=results",
  changeHref: "/decks/new/choose",
  drawBlock: true,
  readReach: true,
});
const SHORT: HandOffReach = {
  target: 3, permits: [1, 2], placed: [],
  buy: { cards: [chip("rhystic", "Rhystic Study")], cents: 3200, overBudget: false, overCents: 0, raisedBudgetCents: null, budgetLeftCents: 15000, selectedBuys: [] },
};
const rowText = (key: string) => screen.getAllByTestId("hand-off-row").find((r) => r.textContent?.startsWith(key))!.textContent;
const createButton = () => screen.getByRole("button", { name: /Create deck/ });
const nameIt = () => fireEvent.change(screen.getByLabelText(createPreFilledCopy.deckName), { target: { value: "Sai’s Workshop" } });
const submit = () => act(async () => fireEvent.submit(screen.getByLabelText(createPreFilledCopy.deckName).closest("form")!));
const settle = async (reach: HandOffReach | null, ho: Parameters<typeof CreatePreFilled>[0]["handOff"] = handOff()) => {
  readReach.mockResolvedValueOnce(reach);
  await act(async () => { render(<CreatePreFilled {...base} handOff={ho} />); });
};

beforeEach(() => {
  createDeck.mockClear();
  readReach.mockReset();
});

// The build choice's own radios (name ending "build-kind") share the role; the Bracket row's are the ones these tests read.
const bracketRadios = () => screen.queryAllByRole("radio").filter((r) => !(r as HTMLInputElement).name.endsWith("build-kind"));

describe("the hand-off's Bracket row, read", () => {
  it("is pending until the read lands, with Create held", async () => {
    readReach.mockReturnValue(new Promise(() => {}));
    render(<CreatePreFilled {...base} handOff={handOff()} />);
    nameIt();
    expect(screen.getByTestId("hand-off-reach-pending").getAttribute("aria-busy")).toBe("true");
    expect(createButton().getAttribute("aria-disabled")).toBe("true");
    expect(readReach).toHaveBeenCalledWith(COMMANDER, handOff().create, [], null);
  });

  it("reached: names the owned Game Changer, which opens like any card, and Create is live", async () => {
    await settle({ target: 3, permits: [3], placed: [{ ...chip("rift", "Cyclonic Rift", true), gameChanger: true }], buy: null });
    expect(rowText("Bracket")).toBe("Bracket3 · ClashThe fill places Cyclonic Rift, a Game Changer you own, so the deck is bracket 3.");
    expect(screen.getByTestId("hand-off-reach-card").tagName).toBe("BUTTON");
    nameIt();
    expect(createButton().hasAttribute("disabled")).toBe(false);
  });

  it("reached by a combo: names both pieces without calling them a Game Changer", async () => {
    await settle({ target: 3, permits: [3], placed: [
      { ...chip("a", "Dramatic Reversal", true), gameChanger: false },
      { ...chip("b", "Isochron Scepter", true), gameChanger: false },
    ], buy: null });
    expect(rowText("Bracket")).toBe("Bracket3 · ClashThe fill places Dramatic Reversal and Isochron Scepter from your cards, so the deck is bracket 3.");
  });

  it("short: one statement and no choice; Create is live and builds to the bracket stated, buying nothing", async () => {
    await settle(SHORT);
    nameIt();
    expect(rowText("Bracket")).toBe("Bracket3 · ClashFrom your cards, the free build is bracket 1-2.");
    expect(bracketRadios()).toHaveLength(0);
    expect(createButton().hasAttribute("disabled")).toBe(false);
    await submit();
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Sai’s Workshop", undefined, null, { ...handOff().create, bracket: 2, bracketBuys: false }, "free");
  });

  it("over budget and own-only read the same: no buy is offered, and the Budget row is the fill's own", async () => {
    await settle({ ...SHORT, buy: { ...SHORT.buy!, overBudget: true, overCents: 700, raisedBudgetCents: 5700, budgetLeftCents: 2500 } }, handOff({ budgetDollars: 50 }));
    expect(rowText("Bracket")).toBe("Bracket3 · ClashFrom your cards, the free build is bracket 1-2.");
    expect(rowText("Budget")).not.toContain("Rhystic Study");
    cleanup();
    await settle(SHORT, handOff({ pool: "own" }));
    expect(rowText("Bracket")).toBe("Bracket3 · ClashFrom your cards, the free build is bracket 1-2.");
    expect(rowText("Budget")).toBe("Budget$150The fill buys nothing for the 99.");
  });

  it("hands the ?select= picks to the read, as the create gets them (round 3)", async () => {
    readReach.mockResolvedValueOnce(null);
    await act(async () => { render(<CreatePreFilled {...base} selectedOracleIds={["0000aaaa-0000-4000-8000-0000000000aa"]} handOff={handOff()} />); });
    expect(readReach).toHaveBeenCalledWith(COMMANDER, handOff().create, ["0000aaaa-0000-4000-8000-0000000000aa"], null);
  });

  it("nothing reaches: a statement with the target's reason, and Create is live", async () => {
    await settle({ target: 3, permits: [1, 2], placed: [], buy: null });
    nameIt();
    expect(rowText("Bracket")).toBe("Bracket3 · ClashNo Game Changer the fill can place fits this commander, so the deck is bracket 1-2.");
    expect(bracketRadios()).toHaveLength(0);
    expect(createButton().hasAttribute("disabled")).toBe(false);
  });

  it("a failed read falls back to today's ceiling line and leaves Create live", async () => {
    readReach.mockRejectedValueOnce(new Error("down"));
    await act(async () => { render(<CreatePreFilled {...base} handOff={handOff()} />); });
    nameIt();
    expect(rowText("Bracket")).toBe("Bracket3 · ClashThe fill keeps every card it chooses inside bracket 3’s limits.");
    expect(createButton().hasAttribute("disabled")).toBe(false);
    await submit();
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Sai’s Workshop", undefined, null, handOff().create, "free");
  });

  it("reads nothing without the flag: today's line, no call", async () => {
    render(<CreatePreFilled {...base} handOff={{ ...handOff(), readReach: false }} />);
    expect(readReach).not.toHaveBeenCalled();
    expect(rowText("Bracket")).toBe("Bracket3 · ClashThe fill keeps every card it chooses inside bracket 3’s limits.");
  });

  it("a same-route change of the inputs drops the result at once, until the new read lands (round 7)", async () => {
    readReach.mockResolvedValueOnce(SHORT);
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<CreatePreFilled {...base} handOff={handOff()} />); });
    nameIt();
    // New answers on the same route: the next read hangs until we let it land.
    let land!: (r: HandOffReach) => void;
    readReach.mockReturnValueOnce(new Promise((resolve) => { land = resolve; }));
    const next = handOff({ budgetDollars: 50 });
    view.rerender(<CreatePreFilled {...base} handOff={next} />);
    // In that same render: pending, Create held. The old answers' bracket cannot submit.
    expect(screen.getByTestId("hand-off-reach-pending")).toBeTruthy();
    expect(createButton().getAttribute("aria-disabled")).toBe("true");
    await submit();
    expect(createDeck).not.toHaveBeenCalled();
    await act(async () => { land(SHORT); });
    await submit();
    expect(createDeck).toHaveBeenCalledWith(COMMANDER, "Sai’s Workshop", undefined, null, { ...next.create, bracket: 2, bracketBuys: false }, "free");
    expect(readReach).toHaveBeenLastCalledWith(COMMANDER, next.create, [], null);
  });
});
