import { describe, expect, it } from "vitest";

import { PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import type { SynopsisFacts } from "../synopsis/facts";
import { buildPlanAlonePrompt, buildSecondPlanPrompt } from "./alone";
import type { DeckGroup } from "./groups";
import { planAloneSchema, planColumns, TAGLINE_RULE, type WinPlan } from "./plan";

const card = (name: string) => ({ oracleId: name.toLowerCase(), name, typeLine: "Creature", quantity: 1, categories: [], oracleText: `${name} does a thing.` });
const facts: SynopsisFacts = {
  commanders: ["Boss"], identity: ["R"], unproducible: [], lands: 36, ramp: 10, keep: { low: 2, high: 4 }, sendBack: { none: 0, under: 1, over: 5 },
  commanderManaValues: [], figures: [2, 4, 10, 36], cards: ["Boss", "Gift", "Wall"].map(card),
};
const overview = { overview: "[[Boss]] punishes whoever stays home.", primer: { strategy: ["Play [[Gift]].", "Play [[Wall]]."], mulligan: { keep: [], sendBack: [] }, tips: [] } };
const none = { note: null, tagline: null };

describe("buildPlanAlonePrompt", () => {
  it("gives the decklist, then the Overview that stays, and asks for the plan alone", () => {
    const { system, user } = buildPlanAlonePrompt(facts, overview, { words: none });
    expect(user).toContain("Gift does a thing.");
    for (const line of [overview.overview, ...overview.primer.strategy]) expect(user.indexOf(line)).toBeGreaterThan(user.indexOf("Wall does a thing."));
    expect(system).toContain("HOW THIS DECK WINS");
    expect(system).toContain("nothing else");
    expect(system).not.toContain(PLAYER_TEXT_SYSTEM_RULE);
  });

  it("marks the player's note as player text, and says how to read it", () => {
    const { system, user } = buildPlanAlonePrompt(facts, overview, { words: { note: "I keep them home.", tagline: "Rawr" } });
    expect(system).toContain(PLAYER_TEXT_SYSTEM_RULE);
    expect(user).toContain("I keep them home.");
    expect(user).not.toContain("Rawr");
  });

  it("lets the cards correct the Overview, and leaves nothing out because the Overview has it", () => {
    const { system } = buildPlanAlonePrompt(facts, overview, { words: none });
    expect(system).toContain("the card is right");
    expect(system).toContain("never leave something out because it is already there");
  });

  it("gives how the commander is usually played", () => {
    const { system, user } = buildPlanAlonePrompt(facts, overview, { words: none, usual: [{ commander: "Boss", themes: ["Pillow Fort"], line: null }] });
    expect(user).toContain("Pillow Fort");
    expect(system).toContain("usual ways of playing this commander");
  });

  it("names no Overview when none of its lines passed", () => {
    const { system, user } = buildPlanAlonePrompt(facts, { overview: null, primer: null }, { words: none });
    expect(`${system}\n${user}`).not.toContain("already written for this deck");
    expect(user).not.toContain("kept as it is");
  });
});

describe("buildSecondPlanPrompt", () => {
  it("gives the draft and what it left out, each card once, and nothing else of the deck", () => {
    const plan: WinPlan = { text: "Boss waits.", parts: [{ label: "Hold on", cards: [{ oracleId: "wall", name: "Wall" }] }] };
    const { user } = buildSecondPlanPrompt({ ...facts, cards: [...facts.cards, card("Bystander")] }, { words: none }, { plan, gaps: [{ name: "Giving gifts", cards: [{ oracleId: "gift", name: "Gift" }], copies: 1, main: true }] });
    expect(user).toContain("Boss waits.");
    expect(user).toContain("- Hold on: Wall");
    expect(user).toContain("Left out: Giving gifts, 1 cards of the deck, such as Gift. The text of those not given above:\n- Gift (Creature): Gift does a thing.");
    for (const name of ["Boss", "Wall"]) expect(user.split(`${name} does a thing.`)).toHaveLength(2);
    expect(user).not.toContain("Bystander");
  });

  it("reads eight cards of a left-out group, names them again for another group, and leaves the rest out", () => {
    const many = Array.from({ length: 12 }, (_, i) => card(`Extra${i}x`));
    const group = (name: string, of: typeof many): DeckGroup => ({ name, main: true, copies: of.length, cards: of.map(({ oracleId, name: n }) => ({ oracleId, name: n })) });
    const gaps = [group("First", many), group("Second", many.slice(4))];
    const full = { words: none, groups: gaps };
    const { user } = buildSecondPlanPrompt({ ...facts, cards: [...facts.cards, ...many] }, full, { plan: { text: "Boss waits.", parts: [] }, gaps });
    const [first, second] = user.split("Left out: First")[1].split("Left out: Second");
    expect(first.match(/does a thing/g)).toHaveLength(8);
    expect(second).toContain("such as Extra4x, Extra5x");
    expect(second.match(/does a thing/g)).toHaveLength(4);
    // The app hands over the whole ask, with every group's every card, and that list is not repeated.
    expect(user).not.toContain("This deck's cards by what they do");
  });

  it("says how to read a tagline and the commander's usual themes", () => {
    const usual = [{ commander: "Boss", themes: ["Goad"], line: null }];
    const { system } = buildSecondPlanPrompt(facts, { words: { note: null, tagline: "No boss needed." }, usual }, { plan: { text: "Boss waits.", parts: [] }, gaps: [] });
    expect(system).toContain(TAGLINE_RULE);
    expect(system).toContain("Never say or hint");
  });

  it("keeps the player's note in the plan, marked as player text", () => {
    const plan: WinPlan = { text: "Boss waits.", parts: [] };
    const { system, user } = buildSecondPlanPrompt(facts, { words: { note: "I keep them home.", tagline: null } }, { plan, gaps: [] });
    expect(user).toContain("I keep them home.");
    expect(system).toContain(PLAYER_TEXT_SYSTEM_RULE);
  });
});

describe("planColumns", () => {
  it("adds the plan and its cards, and leaves a card already in the map", () => {
    const wins: WinPlan = { text: "It wins.", parts: [{ label: "One", cards: [{ oracleId: "gift", name: "Gift" }] }, { label: "Two", cards: [{ oracleId: "new", name: "Wall" }] }] };
    const held = { oracleId: "wall", name: "Wall" };
    expect(planColumns({ cards: { wall: held } }, wins)).toEqual({ wins, cards: { gift: { oracleId: "gift", name: "Gift" }, wall: held } });
  });
});

it("a reply is the plan and nothing else", () => {
  expect(planAloneSchema.safeParse({ wins: { text: "It wins.", parts: [] } }).success).toBe(true);
  expect(planAloneSchema.safeParse({ text: "It wins.", parts: [] }).success).toBe(false);
});
