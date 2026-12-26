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

describe("buildDraftPrompt bracket", () => {
  const card = (id: string, over: Record<string, unknown> = {}) => ({
    oracleId: id, name: id, manaCost: null, typeLine: "Sorcery", oracleText: null, cmc: 2, roles: [], inclusion: null, gameChanger: false,
    fastMana: false, theme: false, land: false, source: "buy" as const, cents: 100, keep: false, inDeck: false, ...over,
  });

  it("makes Clash and High-Power a target as well as a ceiling", () => {
    expect(buildDraftPrompt(input({ bracket: 3 })).user).toContain("Draft 1 to 3 cards marked GC");
    const high = buildDraftPrompt(input({ bracket: 4 })).user;
    expect(high).toContain("a target and a ceiling");
    expect(high).toContain("two or more marked XTURN");
    expect(high).toContain("a combo may also be a backup way to win");
  });

  it("marks extra turns and lists the pool's combos by number at High-Power only", () => {
    const pool = [card("a"), card("b", { extraTurn: true }), card("c")];
    const high = buildDraftPrompt(input({ bracket: 4, pool, combos: [["a", "c"], ["cmd", "b"], ["cmd"]] })).user;
    expect(high).toContain("2. b | Sorcery | XTURN");
    expect(high).toContain("COMBOS the pool can build");
    expect(high).toContain("- 1 + 3");
    expect(high).toContain("- the commander + 2");
    expect(buildDraftPrompt(input({ bracket: 3, pool, combos: [["a", "c"]] })).user).not.toContain("COMBOS");
    // Partners are told apart by name.
    const partners = [{ oracleId: "k", name: "Kratos", manaCost: null, typeLine: "Legendary Creature", oracleText: null }, { oracleId: "at", name: "Atreus", manaCost: null, typeLine: "Legendary Creature", oracleText: null }];
    expect(buildDraftPrompt(input({ bracket: 4, pool, commanders: partners, combos: [["at", "a"]] })).user).toContain("- Atreus + 1");
  });
});

describe("buildDraftPrompt strategies", () => {
  const card = (id: string) => ({
    oracleId: id, name: `Name ${id}`, manaCost: null, typeLine: "Sorcery", oracleText: null, cmc: 2, roles: [], inclusion: null, gameChanger: false,
    fastMana: false, theme: false, land: false, source: "buy" as const, cents: 100, keep: true, inDeck: false,
  });

  it("lists a strategy's cards with their jobs, leaving out any the pool could not hold", () => {
    const { user } = buildDraftPrompt(input({ pool: [card("a")], strategy: { label: "Walkers", blurb: "Recast them.", cards: [{ oracleId: "a", job: "refills" }, { oracleId: "gone", job: "never named" }] } }));
    expect(user).toContain("Recast them.\nIts cards, all in the deck already (marked KEEP); build around them:\n- Name a: refills");
    expect(user).not.toContain("never named");
    expect(user).not.toContain("ADDED BESIDE IT");
  });

  it("never says a card the build doesn't keep is in the deck", () => {
    const { user } = buildDraftPrompt(input({ pool: [card("a"), { ...card("b"), keep: false }], strategy: { label: "Walkers", blurb: "Recast them.", cards: [{ oracleId: "a", job: "refills" }, { oracleId: "b", job: "over the limits" }] } }));
    expect(user).toContain("- Name a: refills");
    expect(user).not.toContain("over the limits");
  });

  it("adds a smaller strategy beside whatever leads", () => {
    const { user } = buildDraftPrompt(input({ pool: [card("a")], beside: { label: "Dice", blurb: "Roll more.", cards: [{ oracleId: "a", job: "rolls" }] } }));
    expect(user).toContain("ADDED BESIDE IT: Dice. Roll more. It takes a few slots and never leads");
    expect(user).toContain("- Name a: rolls");
  });
});

describe("CRITIC_SYSTEM reasons", () => {
  it("asks each swap for one sentence about the card coming in, never the card it replaces", () => {
    expect(CRITIC_SYSTEM).toContain("one complete sentence, at most 25 words");
    expect(CRITIC_SYSTEM).toContain("Never name the card it replaces or compare the two");
    expect(CRITIC_SYSTEM).toContain("do not open with the card's own name");
  });
});

describe("buildDraftPrompt, Budget's per-card cap (Hugh, 2026-12-22)", () => {
  it("marks route-only cards, forbids drafting them, and says the budget never shortens the list", () => {
    const card = { oracleId: "o1", name: "Survival of the Fittest", manaCost: "{1}{G}", typeLine: "Enchantment", oracleText: null, cmc: 2, roles: [], inclusion: null,
      gameChanger: true, fastMana: false, theme: false, land: false, source: "buy" as const, cents: 6400, keep: false, inDeck: false, overCap: true };
    const { user } = buildDraftPrompt(input({ mode: "budget", budgetCents: 20000, pool: [card] }));
    expect(user).toMatch(/1\. Survival of the Fittest .*ROUTE-ONLY/);
    expect(user).toContain("Never draft a card marked ROUTE-ONLY");
    expect(user).toContain("The budget never shortens the list");
  });
});

