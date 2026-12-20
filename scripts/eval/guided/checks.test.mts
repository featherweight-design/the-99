import { describe, expect, it } from "vitest";

import { CASES } from "./cases.mjs";
import { checkSets, runChecks, type CheckFact } from "./checks.mjs";

const card = (over: Partial<CheckFact> & { name: string }): CheckFact => ({
  oracleId: over.name, quantity: 1, isCommander: false, isLand: false, roles: [], gameChanger: false, banned: false,
  offIdentity: false, inSupport: true, cents: 100, ownership: "spare", fromRun: false, typeLine: "Creature", text: "", setCodes: [], ...over,
});

describe("runChecks", () => {
  it("counts land copies in a range, leaving the commander out", () => {
    const deck = [card({ name: "Cmdr", isCommander: true, isLand: true }), card({ name: "Island", isLand: true, quantity: 27, typeLine: "Basic Land — Island" })];
    expect(runChecks(deck, [{ id: "l", kind: "lands", max: 31 }])).toEqual([{ id: "l", pass: true, value: 27 }]);
    expect(runChecks(deck, [{ id: "l", kind: "lands", min: 33 }])[0].pass).toBe(false);
  });

  it("counts nonland copies by type line and by rules text, never lands", () => {
    const deck = [
      card({ name: "Sword", typeLine: "Artifact — Equipment" }), card({ name: "Aura", typeLine: "Enchantment — Aura" }),
      card({ name: "Land", isLand: true, typeLine: "Land — Equipment" }),
      card({ name: "Counter", text: "Counter target spell." }), card({ name: "Bear" }),
    ];
    const out = runChecks(deck, [
      { id: "eq", kind: "type", pattern: "\\bEquipment\\b", min: 1 },
      { id: "ctr", kind: "text", pattern: "counter target", min: 2 },
    ]);
    expect(out).toEqual([{ id: "eq", pass: true, value: 1 }, { id: "ctr", pass: false, value: 1 }]);
  });

  it("passes a names check only when every named card is in", () => {
    const deck = [card({ name: "Approach of the Second Sun" })];
    expect(runChecks(deck, [{ id: "n", kind: "names", names: ["Approach of the Second Sun"] }])[0].pass).toBe(true);
    expect(runChecks(deck, [{ id: "n", kind: "names", names: ["Approach of the Second Sun", "Other"] }])[0]).toEqual({ id: "n", pass: false, value: 1 });
  });

  it("reads a set share over the nonbasic cards, the commander out", () => {
    const deck = [
      card({ name: "Cmdr", isCommander: true }),
      card({ name: "Forest", isLand: true, quantity: 20, typeLine: "Basic Land — Forest" }),
      ...Array.from({ length: 9 }, (_, i) => card({ name: `In ${i}`, setCodes: ["tla"] })),
      card({ name: "Out" }),
    ];
    expect(runChecks(deck, [{ id: "s", kind: "sets", sets: ["tla"], min: 0.85 }])).toEqual([{ id: "s", pass: true, value: 0.9 }]);
  });

  it("names only the sets its checks ask about", () => {
    expect(checkSets([{ id: "a", kind: "sets", sets: ["tla", "tle"], min: 1 }, { id: "b", kind: "lands", max: 30 }, { id: "c", kind: "sets", sets: ["tla"], min: 1 }])).toEqual(["tla", "tle"]);
  });
});

describe("the eval set's checks", () => {
  it("compiles every pattern and keeps check ids unique within a case", () => {
    for (const c of CASES) {
      const checks = [...(c.checks ?? []), ...(c.wordsChecks ?? [])];
      for (const k of checks) if (k.kind === "type" || k.kind === "text") expect(() => new RegExp(k.pattern, "i")).not.toThrow();
      expect(new Set(checks.map((k) => k.id)).size).toBe(checks.length);
    }
  });

  it("gives words-only checks only to a case with words", () => {
    for (const c of CASES) if (c.wordsChecks) expect(c.words).toBeTruthy();
  });
});
