import { describe, expect, it } from "vitest";

import { cutsAsk, cutsNamed } from "./cuts-ask";
import { cutsResponseSchema } from "./cuts-schema";

const cut = { name: "Bear", reason: "Off the list.", cites: [{ kind: "offList" }] };

const FIRST = { wants: "Damage each turn.", feeds: [], crowded: [] };

describe("cutsResponseSchema", () => {
  it("accepts 1 to over cuts and refuses 0 or more than over", () => {
    const s = cutsResponseSchema(2);
    expect(s.safeParse({ ...FIRST, cuts: [cut] }).success).toBe(true);
    expect(s.safeParse({ ...FIRST, cuts: [cut, cut] }).success).toBe(true);
    expect(s.safeParse({ ...FIRST, cuts: [] }).success).toBe(false);
    expect(s.safeParse({ ...FIRST, cuts: [cut, cut, cut] }).data?.cuts).toHaveLength(2);
  });

  it("asks for what pays the deck off before the cuts, so it is written first", () => {
    expect(Object.keys(cutsResponseSchema(1).shape)).toEqual(["wants", "feeds", "crowded", "cuts"]);
    expect(cutsResponseSchema(1).safeParse({ cuts: [cut] }).success).toBe(false);
  });

  it("bounds a reply by the cuts named, not the cuts needed: three over takes six, and the first six of seven", () => {
    const s = cutsResponseSchema(cutsNamed(3));
    const n = (k: number) => ({ ...FIRST, cuts: Array.from({ length: k }, () => cut) });
    expect(cutsAsk(3)).toBe(3);
    expect(s.safeParse(n(6)).success).toBe(true);
    expect(s.safeParse(n(7)).data?.cuts).toHaveLength(6);
  });

  it("bounds a far-over deck at the per-run cap of 20", () => {
    const s = cutsResponseSchema(cutsNamed(40));
    expect(s.safeParse({ ...FIRST, cuts: Array.from({ length: 20 }, () => cut) }).success).toBe(true);
    expect(s.safeParse({ ...FIRST, cuts: Array.from({ length: 21 }, () => cut) }).data?.cuts).toHaveLength(20);
  });

  it("fits a reason to 200 characters rather than failing the reply, and needs a cite", () => {
    const s = cutsResponseSchema(1);
    expect(s.safeParse({ ...FIRST, cuts: [{ ...cut, reason: `It is slow. ${"X".repeat(200)}` }] }).data?.cuts[0].reason).toBe("It is slow.");
    // One unusable cut costs that cut, not the list.
    expect(cutsResponseSchema(2).safeParse({ ...FIRST, cuts: [{ ...cut, reason: "" }, cut] }).data?.cuts).toHaveLength(1);
    expect(s.safeParse({ ...FIRST, cuts: [{ ...cut, cites: [] }] }).success).toBe(false);
  });

  it("types each cite kind's fields", () => {
    const s = cutsResponseSchema(1);
    const ok = (c: object) => s.safeParse({ ...FIRST, cuts: [{ ...cut, cites: [c] }] }).success;
    expect(ok({ kind: "inclusion", pct: 12 })).toBe(true);
    expect(ok({ kind: "inclusion" })).toBe(false);
    expect(ok({ kind: "role", role: "ramp", have: 12, target: 10 })).toBe(true);
    expect(ok({ kind: "role", role: "bogus", have: 1, target: 1 })).toBe(false);
    expect(ok({ kind: "curve", cmc: 3, have: 30 })).toBe(true);
    expect(ok({ kind: "flag", flag: "combo" })).toBe(true);
    expect(ok({ kind: "intent" })).toBe(true);
    expect(ok({ kind: "games" })).toBe(false);
  });
});
