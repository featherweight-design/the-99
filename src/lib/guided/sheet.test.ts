import { describe, expect, it } from "vitest";
import { NO_CARRY } from "./carry-in";
import { guidedChoice } from "./choice";
import type { GuidedOffer } from "./offer";
import { budgetCents, directionShown, initialPicks, landingAfterCreate, stepDone, toGuidedPicks } from "./sheet";

describe("the sheet's picks", () => {
  it("opens with nothing picked unless Help me choose carried an answer", () => {
    const p = initialPicks(NO_CARRY);
    expect(p).toMatchObject({ strategyKey: null, bracket: null, poolMode: null, kept: [] });
    expect(toGuidedPicks(p)).toBeNull();
    const c = initialPicks({ strategyKey: "tokens", bracket: 3, poolMode: "budget", budgetCents: 7500, kept: ["x"], direction: null, themes: [] });
    expect(c).toMatchObject({ strategyKey: "tokens", bracket: 3, poolMode: "budget", budgetText: "75", kept: ["x"] });
  });

  it("hands createDeck whole picks, with the budget only in budget mode", () => {
    const base = { strategyKey: "tokens", bracket: 3 as const, budgetText: "50", kept: ["k"], direction: "" };
    expect(toGuidedPicks({ ...base, poolMode: "owned" })).toEqual({ strategyKey: "tokens", bracket: 3, poolMode: "owned", budgetCents: null, kept: ["k"], direction: null });
    expect(toGuidedPicks({ ...base, poolMode: "budget" })?.budgetCents).toBe(5000);
    expect(toGuidedPicks({ ...base, poolMode: "budget", budgetText: "0" })).toBeNull();
  });

  it("takes whole dollars from $1 to $5,000 and nothing else", () => {
    expect(budgetCents("1")).toBe(100);
    expect(budgetCents(" 5000 ")).toBe(500_000);
    for (const bad of ["", "0", "5001", "12.5", "-3", "1e3", "abc"]) expect(budgetCents(bad)).toBeNull();
    expect(stepDone({ strategyKey: null, bracket: null, poolMode: "budget", budgetText: "", kept: [], direction: "" }, "cards")).toBe(false);
  });
});

describe("the typed direction", () => {
  const ID = "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d";
  const base = { strategyKey: "tokens", bracket: 3 as const, poolMode: "owned" as const, budgetText: "", kept: [] };

  it("seeds from the carried words and goes to the picks as null when blank", () => {
    expect(initialPicks({ ...NO_CARRY, direction: "more goblins" }).direction).toBe("more goblins");
    expect(toGuidedPicks({ ...base, direction: "more goblins" })?.direction).toBe("more goblins");
    expect(toGuidedPicks({ ...base, direction: "  " })?.direction).toBeNull();
  });

  it("shows a tag as its card name", () => {
    expect(directionShown(`lean on [[${ID}|Krenko, Mob Boss]] and goblins `)).toBe("lean on Krenko, Mob Boss and goblins");
    expect(directionShown("plain words")).toBe("plain words");
  });
});

describe("a refused start is never silent", () => {
  const offer = (strategies: number, over: Partial<GuidedOffer["allowance"]> = {}): GuidedOffer => ({
    strategies: Array.from({ length: strategies }, (_, i) => ({ key: `s${i}`, label: `S${i}`, blurb: "", source: "edhrec", backingIds: [], backing: [] })) as GuidedOffer["strategies"],
    allowance: { used: 0, limit: 1, payments: true, ...over } as GuidedOffer["allowance"],
  });

  it("the sheet's pre-check passes and the server still refuses: the deck lands with the refused line's param", () => {
    // Pre-check: a funded reader with a backed strategy is offered the row, ready.
    expect(guidedChoice(offer(2, { limit: 20 })).state).toBe("ready");
    // Server: any reason but a started run lands on the deck with the refusal the page reads.
    for (const reason of ["allowance", "inFlight", "ownerShare", "paused", "notOffered", "noPool", "error"]) {
      expect(landingAfterCreate("d1", reason)).toBe("/decks/d1?guided=refused");
    }
    expect(landingAfterCreate("d1", "started")).toBe("/decks/d1");
    expect(landingAfterCreate("d1", "none")).toBe("/decks/d1");
    // A drafted run lands on its wait's shape, never the deck's.
    expect(landingAfterCreate("d1", "started", true)).toBe("/decks/d1?guided=building");
    expect(landingAfterCreate("d1", "none", true)).toBe("/decks/d1");
    expect(landingAfterCreate("d1", "allowance", true)).toBe("/decks/d1?guided=refused");
  });

  it("asks a v2 offer for guided v2's 3 credits, v1 for its 2", () => {
    // Free credits only: 2 left in the window covers v1, not v2.
    expect(guidedChoice(offer(2, { used: 0, limit: 2 })).state).toBe("ready");
    expect(guidedChoice({ ...offer(2, { used: 0, limit: 2 }), v2: true }).state).toBe("short");
    expect(guidedChoice({ ...offer(2, { used: 0, limit: 3 }), v2: true }).state).toBe("ready");
  });

  it("counts the most held of one kind when no one kind can pay, and names the day the weekly ones are all back", () => {
    const refillAt = new Date("2027-02-16T12:00:00Z");
    expect(guidedChoice({ ...offer(2, { used: 2, limit: 3, earned: 2, weekly: true, refillAt }), v2: true })).toMatchObject({ state: "short", hold: "split", have: 3, most: 2 });
    expect(guidedChoice({ ...offer(2, { used: 2, limit: 3, weekly: true, refillAt }), v2: true })).toMatchObject({ state: "short", hold: "wait", have: 1, refillAt });
  });

  it("names the welcome lot only while it would pay for the run, and says which build the row starts (N1, Q1)", () => {
    const paid = { used: 2, limit: 2 };
    expect(guidedChoice({ ...offer(2, { ...paid, welcome: 15 }), v2: true })).toMatchObject({ state: "ready", welcomeLeft: 15, v2: true });
    // Free credits pay first: the welcome lot is not what funds this run.
    expect(guidedChoice({ ...offer(2, { used: 0, limit: 5, welcome: 15 }), v2: true }).welcomeLeft).toBe(0);
    // Too little in the lot for the whole run: another lot pays it.
    expect(guidedChoice({ ...offer(2, { ...paid, welcome: 2, pack: 40 }), v2: true }).welcomeLeft).toBe(0);
    expect(guidedChoice(offer(2, { ...paid, welcome: 2 }))).toMatchObject({ welcomeLeft: 2, v2: false });
  });

  it("draws the row off with its reason when no strategy is backed", () => {
    expect(guidedChoice(offer(0)).state).toBe("none");
  });

  it("never draws v2 off for the cards the player owns: only credits decide it", () => {
    expect(guidedChoice({ ...offer(0, { limit: 20 }), v2: true }).state).toBe("ready");
  });
});
