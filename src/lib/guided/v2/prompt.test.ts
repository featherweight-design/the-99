import { describe, expect, it } from "vitest";
import { buildDraftPrompt, DRAFT_SYSTEM, type DraftInput } from "./prompt";

const input = (over: Partial<DraftInput> = {}): DraftInput =>
  ({ commanders: [{ name: "Kaalia", manaCost: "{2}{R}{W}{B}", typeLine: "Legendary Creature", oracleText: "" }], strategy: { label: "Angels", blurb: "" },
    read: null, otherThemes: [], bracket: 3, mode: "owned", budgetCents: null, chips: [], words: null, pool: [], nonlandTarget: 60, ...over });

describe("buildDraftPrompt reasons", () => {
  it("asks key-role cards for a 15 to 25 word sentence and the rest for none", () => {
    const { system } = buildDraftPrompt(input({ reasonWords: 12, keySentences: true }));
    expect(system).toContain("wincon, payoff, engine, theme, reveal");
    expect(system).toContain("one full sentence of 15 to 25 words, never fewer than 15");
    expect(system).toContain('give "reason": ""');
    expect(system).toContain('For a card in "winCons", the sentence says how it ends the game');
    expect(system).not.toContain("at most 12 words");
  });

  it("keeps the short-reason rule without key sentences", () => {
    expect(buildDraftPrompt(input()).system).toBe(DRAFT_SYSTEM);
    expect(buildDraftPrompt(input({ reasonWords: 12 })).system).toContain("one short reason, at most 12 words");
  });
});
