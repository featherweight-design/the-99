import { describe, expect, it, vi } from "vitest";

import type { EvidencePack } from "../evidence";
import { asksGameChangers, changersAllowed, withCardFacts } from "./card-facts-read";

vi.mock("../../../db", () => ({ db: {} }));

const card = (id: string) => ({ oracleId: id, name: id, typeLine: "Creature", roles: [], quantity: 1, owned: true, commander: false });
const pack = {
  cards: [card("a"), card("b")],
  staples: [{ oracleId: "s", name: "s", commanders: 1, commanderTotal: 2, owned: false }],
  ownedCandidates: [{ oracleId: "o", name: "o", typeLine: "Artifact" }],
} as unknown as EvidencePack;

describe("withCardFacts", () => {
  it("gives deck cards their text, marks every Game Changer, and leaves a card with no facts as it was", () => {
    const out = withCardFacts(pack, new Map([
      ["a", { text: "Draw a card.", gameChanger: true }], ["s", { text: "Not listed.", gameChanger: true }], ["o", { gameChanger: true }],
    ]), ["Fixture Changer"]);
    expect(out.cards).toEqual([{ ...card("a"), text: "Draw a card.", gameChanger: true }, card("b")]);
    expect(out.staples[0]).toEqual({ ...pack.staples[0], gameChanger: true });
    expect(out.ownedCandidates![0]).toMatchObject({ gameChanger: true });
    expect(out.gameChangers).toEqual(["Fixture Changer"]);
    expect(withCardFacts(pack, new Map(), null)).toEqual(pack);
  });
});

describe("changersAllowed", () => {
  it("offers none under bracket 3, no fast mana at 3, and every one above it or with no aim", () => {
    expect(changersAllowed({ choice: "keep", target: 2 })).toEqual({ any: false, fastMana: false });
    expect(changersAllowed({ choice: "keep", target: 3 })).toEqual({ any: true, fastMana: false });
    expect(changersAllowed({ choice: "up", target: 3 })).toEqual({ any: true, fastMana: true });
    expect(changersAllowed(null)).toEqual({ any: true, fastMana: true });
  });
});

describe("asksGameChangers", () => {
  it("reads a request that names Game Changers, and no other", () => {
    expect(asksGameChangers("swap Gamble for another Game Changer")).toBe(true);
    expect(asksGameChangers("fewer game-changers please")).toBe(true);
    expect(asksGameChangers("more ramp, this game drags")).toBe(false);
  });
});
