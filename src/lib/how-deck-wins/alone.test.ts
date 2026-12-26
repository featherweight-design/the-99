import { describe, expect, it } from "vitest";

import { PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import type { SynopsisFacts } from "../synopsis/facts";
import { buildPlanAlonePrompt } from "./alone";
import { planAloneSchema, planColumns, type WinPlan } from "./plan";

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

  it("gives a first draft and what it left out, for the one more try", () => {
    const plan: WinPlan = { text: "Boss waits.", parts: [{ label: "Hold on", cards: [{ oracleId: "wall", name: "Wall" }] }] };
    const { user } = buildPlanAlonePrompt(facts, overview, { words: none }, { plan, gaps: [{ name: "Giving gifts", cards: [{ oracleId: "gift", name: "Gift" }], copies: 1, main: true }] });
    expect(user).toContain("Boss waits.");
    expect(user).toContain("- Hold on: Wall");
    expect(user).toContain("It leaves out Giving gifts (Gift).");
  });

  it("names no Overview when none of its lines passed", () => {
    const { system, user } = buildPlanAlonePrompt(facts, { overview: null, primer: null }, { words: none });
    expect(`${system}\n${user}`).not.toContain("already written for this deck");
    expect(user).not.toContain("kept as it is");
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
