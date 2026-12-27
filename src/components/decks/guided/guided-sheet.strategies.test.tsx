import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { GuidedSheet, type CommanderReadState } from "./guided-sheet";
import { avail, heldBy } from "../../commanders/availability-fixture";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { strategyIdeasCopy } from "../../../lib/copy/strategy-ideas";
import type { IdeaView, StrategyToBuild } from "../../../lib/commander-strategies/types";
import type { CarryIn } from "../../../lib/guided/carry-in";
import type { GuidedPicks } from "../../../lib/guided/run";

const copy = guidedBuildCopy.sheet;
const ideasCopy = strategyIdeasCopy.guided;
const asOf = new Date("2026-12-26T00:00:00Z");
const price = { cents: 150, foilCents: null, etchedCents: null, asOf };
type Card = IdeaView["cards"][number];
const card = (oracleId: string, over: Partial<Card> = {}): Card => ({ oracleId, name: `Card ${oracleId}`, imageUri: null, owned: false, availability: null, price, job: `job ${oracleId}`, ...over });
const free = (id: string) => card(id, { owned: true, availability: avail("free") });
const idea = (id: string, kind: IdeaView["kind"], cards: Card[]): IdeaView => ({ id, kind, role: "strategy", name: `Idea ${id}`, pitch: "p", why: "w", early: "e", catch: "c", hinge: null, hingeOracleId: null, cards });
const offer = (ideas: IdeaView[]) => ({
  ideas, newestAsOf: asOf,
  facts: Object.fromEntries(ideas.flatMap((i) => i.cards.map((c) => [c.oracleId, { cents: c.price?.cents ?? null, gameChanger: false, fastMana: false, landDenial: false, extraTurn: false }]))),
});
const deck = idea("deck", "build", [free("a"), card("b"), card("c", { price: null })]);
const other = idea("other", "build", [card("d")]);
const side = idea("side", "add", [card("e")]);
const equipment = { label: "Equipment", key: "equipment" };
const strategies = [{ ...equipment, blurb: "Suit up.", source: "edhrec", backing: [] }, { key: "auras", label: "Auras", blurb: "Enchant.", source: "edhrec", backing: [] }] as never;
const carry: CarryIn = { strategyKey: null, bracket: 3, poolMode: "cap", budgetCents: null, kept: [], direction: null, themes: [] };
const read = (over: Partial<Extract<CommanderReadState, { at: "read" }>> = {}): CommanderReadState => ({
  at: "read", read: { themes: [{ ...equipment, cardWord: null, target: 10, why: "x" }], notes: ["A note."] }, offered: offer([deck, other, side]), ...over,
});
function sheet(commanderRead: CommanderReadState, over: { strategy?: StrategyToBuild; onConfirm?: (p: GuidedPicks) => void } = {}) {
  return render(<GuidedSheet commanderName="Dogmeat" deckName="Scrappy" strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={false} onConfirm={over.onConfirm ?? (() => {})} onClose={() => {}} commanderRead={commanderRead} strategy={over.strategy} />);
}
// On the strategy's own card: the box above has a × of the same name.
const cardPress = (what: "build" | "add" | "remove", i: IdeaView) => within(screen.getByTestId("less-obvious")).getByRole("button", { name: ideasCopy.pressAria(what, i.name) });
const press = (...on: Parameters<typeof cardPress>) => fireEvent.click(cardPress(...on));
const box = () => screen.getByTestId("commander-read");
const next = () => screen.getByRole("button", { name: copy.next.bracket }) as HTMLButtonElement;
const toCards = () => { fireEvent.click(next()); fireEvent.click(screen.getByRole("button", { name: copy.next.cards })); };

describe("GuidedSheet strategies", () => {
  it("puts the less obvious strategies under the typical one, and draws neither name without them", () => {
    const { unmount } = sheet(read());
    expect(screen.getByText(strategyIdeasCopy.typical)).toBeTruthy();
    expect(within(screen.getByTestId("less-obvious")).getAllByRole("article")).toHaveLength(3);
    unmount();
    sheet(read({ offered: undefined }));
    expect(screen.queryByText(strategyIdeasCopy.typical)).toBeNull();
    expect(screen.queryByTestId("less-obvious")).toBeNull();
  });

  it("swaps the themes for a plan, and brings them back when it is removed", () => {
    sheet(read());
    press("build", deck);
    expect(box().textContent).toContain(ideasCopy.head);
    expect(box().textContent).toContain(ideasCopy.planLine("Equipment"));
    expect(box().textContent).not.toContain("A note.");
    expect(screen.queryByRole("button", { name: copy.read.addAria("Auras") })).toBeNull();
    fireEvent.click(within(box()).getByRole("button", { name: copy.read.removeAria(deck.name) }));
    expect(document.activeElement?.textContent).toBe(copy.read.head("Dogmeat"));
    expect(within(box()).getByRole("button", { name: copy.read.removeAria("Equipment") })).toBeTruthy();
    expect(screen.getByRole("button", { name: copy.read.addAria("Auras") })).toBeTruthy();
  });

  it("takes one plan at a time, and an addition beside it", () => {
    let sent: GuidedPicks | null = null;
    sheet(read(), { onConfirm: (p) => { sent = p; } });
    press("build", deck);
    press("add", side);
    press("build", other);
    expect(screen.getByRole("button", { name: ideasCopy.pressAria("build", deck.name) })).toBeTruthy();
    expect(box().textContent).toContain(`${ideasCopy.also}${side.name}`);
    toCards();
    fireEvent.click(screen.getByRole("button", { name: ideasCopy.confirm }));
    expect(sent).toMatchObject({ strategyKey: "plan", strategies: ["other", "side"] });
  });

  it("sends an empty list when none is picked, so a removed one is not kept", () => {
    let sent: GuidedPicks | null = null;
    sheet(read(), { strategy: { id: "deck", name: deck.name, cardIds: ["a", "b", "c"] }, onConfirm: (p) => { sent = p; } });
    expect(box().textContent).toContain(deck.name);
    press("remove", deck);
    toCards();
    fireEvent.click(screen.getByRole("button", { name: copy.confirm.press("Equipment") }));
    expect(sent).toMatchObject({ strategyKey: "equipment", strategies: [], kept: [] });
  });

  it("keeps a carried strategy's cards as picks when the step can't offer it", () => {
    let sent: GuidedPicks | null = null;
    sheet(read({ offered: undefined }), { strategy: { id: "deck", name: deck.name, cardIds: ["a", "b"] }, onConfirm: (p) => { sent = p; } });
    toCards();
    expect(screen.getByText(copy.cards.picks(2))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.confirm.press("Equipment") }));
    expect(sent).toMatchObject({ kept: ["a", "b"] });
    expect(sent).not.toHaveProperty("strategies");
  });

  it("says what Only cards I own leaves out, and what each choice keeps", () => {
    sheet(read());
    press("build", deck);
    toCards();
    expect(screen.getByText(ideasCopy.ownLine(1, 3))).toBeTruthy();
    // One card has no price, so a build that buys can't take it either.
    expect(screen.getByText(ideasCopy.keeps(2, 3, deck.name))).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(copy.cards.own.name) }));
    expect(screen.getByText(ideasCopy.keeps(1, 3, deck.name))).toBeTruthy();
  });

  it("counts a held copy once its deck is selected to take cards from", () => {
    const held = idea("held", "build", [card("h", { availability: heldBy("Other deck") })]);
    sheet(read({ offered: offer([held]), pullDecks: [{ id: "deck-1", name: "Other deck" }] }));
    press("build", held);
    toCards();
    expect(screen.getByText(ideasCopy.ownLine(0, 1))).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: /Other deck/ }));
    expect(screen.queryByText(ideasCopy.ownLine(0, 1))).toBeNull();
  });

  it("draws the plan's box when the commander read failed, and the single pick again without it", () => {
    sheet({ at: "failed", offered: offer([deck]) });
    expect(screen.getByRole("radiogroup", { name: copy.strategy.q })).toBeTruthy();
    press("build", deck);
    expect(box().textContent).toContain(ideasCopy.planLine(null));
    expect(next().disabled).toBe(false);
    press("remove", deck);
    expect(screen.queryByTestId("commander-read")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: copy.strategy.q })).toBeTruthy();
  });

  it("keeps the pressed button mounted when the read failed, and × leaves the focus in the step", () => {
    sheet({ at: "failed", offered: offer([deck]) });
    const pressed = cardPress("build", deck);
    fireEvent.click(pressed);
    expect(cardPress("remove", deck)).toBe(pressed);
    fireEvent.click(within(box()).getByRole("button", { name: copy.read.removeAria(deck.name) }));
    expect(document.activeElement?.textContent).toBe(strategyIdeasCopy.less);
  });

  describe("a strategy that needs a bracket", () => {
    const wipes: IdeaView = { ...idea("wipes", "build", [card("w"), card("x")]), needs: { bracket: 5, out: 1, past: 1, of: 2, why: "lands" } };
    const turns: IdeaView = { ...idea("turns", "add", [card("t")]), needs: { bracket: 4, out: 1, past: 1, of: 1, why: "turns" } };
    const withNeeds = read({ offered: offer([wipes, turns, side]) });
    const rows = () => within(screen.getByRole("radiogroup", { name: copy.bracket.q })).getAllByRole("radio") as HTMLButtonElement[];

    it("sets it, turns the others off, the highest of two", () => {
      let sent: GuidedPicks | null = null;
      sheet(withNeeds, { onConfirm: (p) => { sent = p; } });
      press("add", turns);
      press("build", wipes);
      fireEvent.click(next());
      expect(rows().map((r) => [r.getAttribute("aria-checked"), r.disabled])).toEqual([["false", true], ["false", true], ["false", true], ["true", false]]);
      expect(screen.getByText(ideasCopy.bracketSet(wipes.name, "Unlimited"))).toBeTruthy();
      expect(screen.getByText(ideasCopy.unlimited(1, wipes.name))).toBeTruthy();
      fireEvent.click(rows()[1]!);
      fireEvent.click(screen.getByRole("button", { name: copy.next.cards }));
      fireEvent.click(screen.getByRole("button", { name: ideasCopy.confirm }));
      expect(sent).toMatchObject({ bracket: 5, strategies: ["wipes", "turns"] });
    });

    it("goes back to the strategies from the bracket, and gives the player's own back when it goes", () => {
      sheet(withNeeds);
      press("add", turns);
      fireEvent.click(next());
      // High-Power is one of the three it always offers, so no fourth row.
      expect(rows().map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "false", "true"]);
      fireEvent.click(screen.getByRole("button", { name: ideasCopy.change }));
      press("remove", turns);
      fireEvent.click(next());
      expect(rows().map((r) => [r.getAttribute("aria-checked"), r.disabled])).toEqual([["false", false], ["true", false], ["false", false]]);
    });
  });
});
