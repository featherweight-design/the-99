import { describe, expect, it } from "vitest";

import type { DraftPoolCard } from "./pool";
import type { DraftReply } from "./prompt";
import { checkDraft, landCountFor, LANDS_MAX, LANDS_MIN } from "./validate";

const card = (i: number, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: `o${i}`, name: `Card ${i}`, manaCost: null, typeLine: "Creature", oracleText: null, cmc: 3, roles: [], inclusion: null,
  gameChanger: false, fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, inDeck: false, ...over,
});
const reply = (ns: number[], winCons: number[] = []): DraftReply => ({ cards: ns.map((n) => ({ n, role: "engine", reason: "fits" })), winCons, plan: ["a", "b", "c"] });
const opts = { body: 99, bracket: 3 as const, mode: "cap" as const, budgetCents: null, landReserveCents: 0, chips: [] };
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe("landCountFor", () => {
  it("follows the curve: a low ninja curve runs 27, a three-drop midrange deck 35", () => {
    const low = [...Array(8)].map(() => ({ cmc: 2, roles: ["ramp"] })).concat([...Array(60)].map(() => ({ cmc: 2, roles: [] })));
    const mid = [...Array(10)].map(() => ({ cmc: 3, roles: ["ramp"] })).concat([...Array(54)].map(() => ({ cmc: 3, roles: [] })));
    expect(landCountFor(low, null)).toBe(27);
    expect(landCountFor(mid, null)).toBe(35);
    expect(landCountFor(mid, "fewer")).toBe(33);
    expect(landCountFor([{ cmc: 9, roles: [] }], null)).toBe(LANDS_MAX);
    expect(landCountFor([{ cmc: 0, roles: [] }], null)).toBe(LANDS_MIN);
  });
});

describe("checkDraft budget", () => {
  it("pays for a win condition before an unprotected buy ranked above it", () => {
    const p = [card(1, { cents: 1000 }), card(2, { cents: 1000 })];
    const out = checkDraft(reply([1, 2], [2]), p, { ...opts, mode: "budget", budgetCents: 1000, landReserveCents: 0 });
    expect(out.picks.map((x) => x.oracleId)).toEqual(["o2"]);
    expect(out.spentCents).toBe(1000);
  });
});

describe("checkDraft", () => {
  const pool = range(1, 80).map((i) => card(i));

  it("keeps a ranked prefix sized to the land count, and every win condition", () => {
    const out = checkDraft(reply(range(1, 72), [72]), pool, opts);
    const slots = 99 - out.landsToAdd;
    expect(out.picks).toHaveLength(slots);
    expect(out.picks.map((p) => p.oracleId)).toContain("o72");
    expect(out.picks.map((p) => p.oracleId)).not.toContain(`o${slots}`);
    expect(out.short).toBe(0);
    expect(out.plan).toEqual(["a", "b", "c"]);
  });

  it("drops numbers outside the pool and repeats, and reports the shortfall", () => {
    const out = checkDraft(reply([1, 1, 500, 2]), pool, opts);
    expect(out.picks.map((p) => p.oracleId)).toEqual(["o1", "o2"]);
    expect(out.drops).toEqual(expect.arrayContaining([{ name: "Card 1", rule: "duplicate" }, { name: "#500", rule: "notInPool" }]));
    expect(out.short).toBe(99 - out.landsToAdd - 2);
  });

  it("puts Keep cards in first, and holds the bracket's ceilings in rank order", () => {
    const p = [card(1, { gameChanger: true }), card(2, { gameChanger: true }), card(3, { gameChanger: true, fastMana: true }), card(4, { keep: true })];
    const out = checkDraft(reply([1, 2, 3]), p, { ...opts, bracket: 3 });
    expect(out.picks.map((x) => x.oracleId)).toEqual(["o4", "o1", "o2"]);
    expect(out.drops).toContainEqual({ name: "Card 3", rule: "fastMana" });
    const b2 = checkDraft(reply([1, 2]), p, { ...opts, bracket: 2 });
    expect(b2.picks.map((x) => x.oracleId)).toEqual(["o4"]);
  });

  it("spends a whole-deck budget: the land share first, then the lowest-ranked buys go", () => {
    const p = [card(1, { cents: 1000 }), card(2, { cents: 0 }), card(3, { cents: 1000 }), card(4, { cents: 500 })];
    const out = checkDraft(reply([1, 2, 3, 4], [3]), p, { ...opts, mode: "budget", budgetCents: 2500, landReserveCents: 500 });
    expect(out.picks.map((x) => x.oracleId)).toEqual(["o1", "o2", "o3"]);
    expect(out.spentCents).toBe(2000);
    expect(out.drops).toContainEqual({ name: "Card 4", rule: "budget" });
  });
});

describe("checkDraft reveal and combo", () => {
  it("leaves cards drafted as reveal out of the land count, so big reveal payoffs do not buy lands", () => {
    const pool = [...range(1, 62).map((i) => card(i, { cmc: 2, roles: i <= 8 ? ["ramp"] : [] })), ...range(63, 70).map((i) => card(i, { cmc: 12 }))];
    const ranked = { cards: [...range(63, 70), ...range(1, 62)].map((n) => ({ n, role: n >= 63 ? "reveal" : "engine", reason: "r" })), winCons: [], plan: null };
    const counted = { ...ranked, cards: ranked.cards.map((c) => ({ ...c, role: "engine" })) };
    const asReveal = checkDraft(ranked, pool, opts);
    const asCast = checkDraft(counted, pool, opts);
    expect(asReveal.landsToAdd).toBeLessThan(asCast.landsToAdd);
    expect(asReveal.picks.filter((p) => p.role === "reveal")).toHaveLength(8);
  });

  it("with an uncast commander, its most expensive cards leave the land count even when the draft did not tag them", () => {
    const pool = [...range(1, 62).map((i) => card(i, { cmc: 2 })), ...range(63, 66).map((i) => card(i, { cmc: 12 })), card(67, { cmc: 6 })];
    const draft = { cards: [...range(63, 67), ...range(1, 62)].map((n) => ({ n, role: "engine", reason: "r" })), winCons: [], plan: null };
    const plain = checkDraft(draft, pool, opts);
    const uncast = checkDraft(draft, pool, { ...opts, uncast: true });
    expect(uncast.landsToAdd).toBeLessThan(plain.landsToAdd);
  });

  it("reads a commander's free cards near its own mana value for the land count (Kaalia, 2026-12-21)", () => {
    // Kaalia's staging build: 39 Angels, Demons and Dragons around six mana, 20 cheap spells, 8 of them ramp: 40 lands as cast.
    const pool = [
      ...range(1, 39).map((i) => card(i, { cmc: 6, typeLine: i % 3 === 0 ? "Creature — Dragon" : i % 3 === 1 ? "Creature — Angel" : "Creature — Demon" })),
      ...range(40, 47).map((i) => card(i, { cmc: 2, typeLine: "Artifact", roles: ["ramp"] })),
      ...range(48, 59).map((i) => card(i, { cmc: 2, typeLine: "Instant" })),
    ];
    const draft = { cards: range(1, 59).map((n) => ({ n, role: "payoff", reason: "r" })), winCons: [], plan: null };
    const plain = checkDraft(draft, pool, opts);
    const free = checkDraft(draft, pool, { ...opts, free: { kinds: ["Angel", "Demon", "Dragon"], commanderMv: 3 } });
    expect(plain.landsToAdd).toBe(LANDS_MAX);
    expect(free.landsToAdd).toBeGreaterThanOrEqual(34);
    expect(free.landsToAdd).toBeLessThanOrEqual(37);
    // A kind none of the cards carries, or no kinds at all, leaves the count as cast.
    expect(checkDraft(draft, pool, { ...opts, free: { kinds: ["Ninja"], commanderMv: 3 } }).landsToAdd).toBe(LANDS_MAX);
    expect(checkDraft(draft, pool, { ...opts, free: { kinds: [], commanderMv: 3 } }).landsToAdd).toBe(LANDS_MAX);
  });

  it("spends the reveal cap only on picks that can make the deck", () => {
    // Three kept 10-drops lead; eight reveal picks sit past any cut (ranks 81-88).
    const pool = [...range(1, 3).map((i) => card(i, { cmc: 10 })), ...range(4, 80).map((i) => card(i, { cmc: 2 })), ...range(81, 88).map((i) => card(i, { cmc: 12 }))];
    const cards = range(1, 88).map((n) => ({ n, role: n >= 81 ? "reveal" : "engine", reason: "r" }));
    const withCutReveals = checkDraft({ cards, winCons: [], plan: null }, pool, { ...opts, uncast: true });
    const without = checkDraft({ cards: cards.slice(0, 80), winCons: [], plan: null }, pool, { ...opts, uncast: true });
    expect(withCutReveals.landsToAdd).toBe(without.landsToAdd);
  });

  it("takes a banned combo piece out, the next ranked card in, but never a Keep card", () => {
    const pool = [card(1), card(2), card(3), card(4, { keep: true })];
    const out = checkDraft(reply([1, 2, 3, 4]), pool, { ...opts, banned: new Set(["o2", "o4"]) });
    expect(out.picks.map((p) => p.oracleId)).toEqual(["o4", "o1", "o3"]);
    expect(out.drops).toContainEqual({ name: "Card 2", rule: "combo" });
  });
});
