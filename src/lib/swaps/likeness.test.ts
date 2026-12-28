import { describe, expect, it } from "vitest";

import { likeness, rulesTerms, rulesWords } from "./likeness";

const terms = (name: string, oracleText: string) => rulesTerms({ name, oracleText });

describe("rulesWords", () => {
  it("reads the front face, a card's own name and `this creature` alike, and no reminder text", () => {
    expect(rulesWords({ name: "Elf Lord", oracleText: "Trample (It can deal excess damage.)\nWhen Elf Lord enters, draw a card.\n//\nDestroy target land." }))
      .toEqual(["trample", "when", "~", "enters", "draw", "a", "card"]);
    expect(rulesWords({ name: "Elf Lord", oracleText: "When this creature enters, draw a card." })).toEqual(["when", "~", "enters", "draw", "a", "card"]);
  });
});

describe("likeness", () => {
  const stampede = terms("Overwhelming Stampede", "Until end of turn, creatures you control gain trample and get +X/+X, where X is the greatest power among creatures you control.");
  const hoof = terms("Craterhoof Behemoth", "Haste\nWhen this creature enters, creatures you control gain trample and get +X/+X until end of turn, where X is the number of creatures you control.");
  const chieftain = terms("Centaur Chieftain", "Haste\nThreshold — As long as seven or more cards are in your graveyard, this creature has \"When this creature enters, creatures you control get +1/+1 and gain trample until end of turn.\"");

  it("is 1 for the same words, 0 for none, and the same both ways", () => {
    expect(likeness(hoof, hoof)).toBeCloseTo(1);
    expect(likeness(hoof, terms("Blank", ""))).toBe(0);
    expect(likeness(hoof, stampede)).toBeCloseTo(likeness(stampede, hoof));
  });

  it("tells a real stand-in from a card that shares only its jobs", () => {
    expect(likeness(hoof, stampede)).toBeGreaterThan(likeness(hoof, chieftain));
  });
});
