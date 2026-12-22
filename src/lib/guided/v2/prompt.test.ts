import { describe, expect, it } from "vitest";
import { CRITIC_SYSTEM } from "./critic";
import { buildDraftPrompt, DRAFT_SYSTEM, type DraftInput } from "./prompt";

const input = (over: Partial<DraftInput> = {}): DraftInput =>
  ({ commanders: [{ name: "Kaalia", manaCost: "{2}{R}{W}{B}", typeLine: "Legendary Creature", oracleText: "" }], strategy: { label: "Angels", blurb: "" },
    read: null, otherThemes: [], bracket: 3, mode: "owned", budgetCents: null, chips: [], words: null, pool: [], nonlandTarget: 60, ...over });

describe("buildDraftPrompt reasons", () => {
  it("asks key-role cards for a sentence of at most 25 words and the rest for none", () => {
    const { system, user } = buildDraftPrompt(input({ reasonWords: 12, keySentences: true }));
    expect(user).toContain('{"n": 12, "role": "ramp", "reason": ""}');
    expect(user).not.toContain("<short reason>");
    expect(system).toContain("wincon, payoff, engine, theme, reveal");
    expect(system).toContain("one complete sentence, at most 25 words");
    expect(system).toContain('give "reason": ""');
    expect(system).toContain('For a card in "winCons", the sentence says how it ends the game');
    expect(system).not.toContain("at most 12 words");
  });

  it("keeps the short-reason rule without key sentences", () => {
    expect(buildDraftPrompt(input()).system).toBe(DRAFT_SYSTEM);
    expect(buildDraftPrompt(input({ reasonWords: 12 })).system).toContain("one short reason, at most 12 words");
  });
});

describe("CRITIC_SYSTEM reasons", () => {
  it("asks each swap for one sentence about the card coming in, never the card it replaces", () => {
    expect(CRITIC_SYSTEM).toContain("one complete sentence, at most 25 words");
    expect(CRITIC_SYSTEM).toContain("Never name the card it replaces or compare the two");
    expect(CRITIC_SYSTEM).toContain("do not open with the card's own name");
  });
});
