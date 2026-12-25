import { describe, expect, it } from "vitest";
import { asksFewerCombos, protectedCombo } from "./combo-guard";

describe("asksFewerCombos", () => {
  it.each([
    "Cut the infinite combos", "no infinite combos please", "I don\u2019t like combos", "Fewer combos, more combat",
    "a casual deck without infinite combos", "get rid of the loop", "take out the combo",
    "I don't want to win with infinite combos", "No more combos",
    "Take the combo out", "Cut down on combos", "Cut both combos", "No 2-card combos", "Make it combo-free",
  ])("reads a request for fewer: %s", (text) => expect(asksFewerCombos(text)).toBe(true));

  it.each([
    "Don\u2019t cut my combos", "Trim the curve without breaking my combos", "Keep the combo, cut some lands", "Find me more combos",
    "More ramp", "I don't want to cut the combo",
    "I don't want to lose my combo", "No changes to my combo", "Avoid breaking the combo", "Cut lands to speed up the combo",
    "Replace weak cards with combo pieces", "Less ramp and more combo pieces", "No combo pieces should be cut",
    "No infinite combo pieces cut please", "Avoid cutting the combo",
    "Cut cards that do nothing without the combo", "The deck can't win without the combo", "Cut cards that don't need the combo",
    "You can't cut the combo", "I cannot cut my combos", "please don't, whatever you do, cut the combo", "I don't want fewer combos",
    "There is no combo in this deck, please add one", "Don't take the combo out",
  ])("never reads one that keeps them: %s", (text) => expect(asksFewerCombos(text)).toBe(false));

  it("is false with no words", () => expect(asksFewerCombos(null)).toBe(false));
});

describe("protectedCombo", () => {
  const candidates = ["a", "b", "c", "d"].map((oracleId) => ({ oracleId, typeLine: oracleId === "d" ? "Basic Land \u2014 Island" : "Artifact" }));
  const pieces = new Map([["a", "assembled"], ["b", "oneShort"], ["d", "assembled"]] as const);
  const base = { pieces, candidates, needed: 2, fewerCombos: false };

  it("protects the assembled pieces, never a piece one card short or a basic land", () => {
    expect(protectedCombo(base)).toEqual(["a"]);
  });

  it("protects none when the player asked for fewer, when the read failed, or a piece asked out by name", () => {
    expect(protectedCombo({ ...base, fewerCombos: true })).toEqual([]);
    expect(protectedCombo({ ...base, pieces: null })).toEqual([]);
    expect(protectedCombo({ ...base, exempt: new Set(["a"]) })).toEqual([]);
  });

  it("protects none when the cards outside the combos cannot fill the cuts asked for", () => {
    expect(protectedCombo({ ...base, needed: 3 })).toEqual(["a"]);
    expect(protectedCombo({ ...base, needed: 4 })).toEqual([]);
  });
});
