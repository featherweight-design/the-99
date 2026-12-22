import { describe, expect, it } from "vitest";

import { draftFacts, runThemes } from "./facts";
import type { DraftPoolCard } from "./pool";
import type { DraftChecked } from "./validate";

const card = (id: string, over: Partial<DraftPoolCard> = {}): DraftPoolCard => ({
  oracleId: id, name: id, manaCost: "{1}", typeLine: "Creature", oracleText: null, cmc: 2, roles: [], inclusion: null,
  gameChanger: false, fastMana: false, theme: false, land: false, source: "buy", cents: 100, keep: false, inDeck: false, ...over,
});
const pick = (id: string, over: Partial<DraftChecked["picks"][number]> = {}) => ({ oracleId: id, name: id, role: "engine", reason: "", cents: 0, land: false, protected: false, ...over });

describe("draftFacts", () => {
  // "topup" is code's own add (the free top-up): a Game Changer the picks never held, which the rows must still count.
  const pool = [card("a", { cmc: 1, source: "spare" }), card("b", { cmc: 4, gameChanger: true }), card("c", { cmc: 3, keep: true }), card("dual", { land: true }),
    card("topup", { cmc: 0, gameChanger: true, source: "spare", cents: 0 })];
  const checked: DraftChecked = {
    picks: [pick("a"), pick("b", { protected: true }), pick("c", { protected: true }), pick("dual", { land: true })],
    landsToAdd: 30, short: 0, drops: [], spentCents: 0, plan: null, reveals: 1,
  };
  const draft = [
    { oracleId: "a", quantity: 1, land: false, role: "engine", reason: null }, { oracleId: "b", quantity: 1, land: false, role: "wincon", reason: null },
    { oracleId: "c", quantity: 1, land: false, role: "engine", reason: null }, { oracleId: "topup", quantity: 1, land: false, role: "draw", reason: null },
    { oracleId: "dual", quantity: 1, land: true, role: "land", reason: null },
    { oracleId: "forest", quantity: 20, land: true, role: "land", reason: null }, { oracleId: "grove", quantity: 1, land: true, role: "land", reason: null },
  ];
  const facts = draftFacts({
    checked, draft, pool, basicIds: new Set(["forest"]), read: { themes: [], notes: ["Plays wide.", "Protect the commander."], notesShort: ["Goes wide"] }, bracket: 3,
    chips: [{ id: "k", hard: true, label: "Keep Sol Ring", rule: { kind: "keep", oracleId: "sol", name: "Sol Ring" } }, { id: "s", hard: false, label: "Fast", rule: { kind: "style", text: "fast" } }],
    criticSwaps: 2, combos: true,
  });

  it("counts what the run wrote and tagged, never a model's say-so", () => {
    // (1 + 4 + 3 + 0) / 4, one decimal: the body as written, top-up included.
    expect(facts.lands).toEqual({ count: 22, avg: 2, reveals: 1, basics: 20 });
    expect(facts.gameChangers).toEqual(["b", "topup"]);
    expect(facts.gcMax).toBe(3);
    expect(facts.spares).toBe(2);
    // A kept card is protected too, but it is no win condition.
    expect(facts.winCons).toEqual(["b"]);
    expect(facts.wordsHeld).toEqual(["Keep Sol Ring"]);
    expect(facts).toMatchObject({ criticSwaps: 2, notes: ["Plays wide.", "Protect the commander."], notesShort: ["Goes wide", null] });
  });

  it("stores the decks the player selected to take cards from, so Ready's To buy can leave their copies out", () => {
    expect(facts).not.toHaveProperty("pullDecks");
    const read = { themes: [], notes: [] };
    expect(draftFacts({ checked, draft, pool, basicIds: new Set(), read, bracket: 3, chips: [], criticSwaps: 0, combos: false, pullDecks: ["d-elves"] }).pullDecks).toEqual(["d-elves"]);
  });

  it("says a combo stays only at bracket 4", () => {
    expect(facts.combos).toBe(false);
  });
});

describe("runThemes", () => {
  const read = { themes: [{ label: "Equipment", key: "equipment", cardWord: "Equipment", target: 12, why: "" }, { label: "Auras", key: null, cardWord: "Aura", target: 10, why: "" }], notes: [] };
  const offered = [{ key: "equipment", label: "Equipment" }, { key: "tokens", label: "Tokens" }];
  const pick = { key: "equipment", label: "Equipment" };

  it("keeps the player's themes in their order, held to the read and the offers", () => {
    expect(runThemes([{ label: "Auras", key: null }, { label: "Tokens", key: "tokens" }, { label: "Made up", key: null }, { label: "x", key: "nope" }], read, offered, pick))
      .toEqual([{ label: "Auras", key: null }, { label: "Tokens", key: "tokens" }]);
  });

  it("falls back to the read's themes, then to the strategy pick", () => {
    expect(runThemes(undefined, read, offered, pick)).toEqual([{ label: "Equipment", key: "equipment" }, { label: "Auras", key: null }]);
    expect(runThemes("junk", null, offered, pick)).toEqual([pick]);
  });

  it("keeps one of a keyed theme and the read's plain one of the same name", () => {
    expect(runThemes([{ label: "Auras", key: "auras" }, { label: "Auras", key: null }, { key: "tokens" }], read, [...offered, { key: "auras", label: "Auras" }], pick))
      .toEqual([{ label: "Auras", key: "auras" }, { label: "Tokens", key: "tokens" }]);
  });

  it("drops a repeat and caps at three", () => {
    const sent = [{ key: "equipment" }, { key: "equipment" }, { label: "Auras", key: null }, { key: "tokens" }];
    expect(runThemes([...sent, { key: "tokens" }], { ...read, themes: [...read.themes, { label: "Wide", key: null, cardWord: null, target: 0, why: "" }] }, offered, pick).map((t) => t.label))
      .toEqual(["Equipment", "Auras", "Tokens"]);
  });
});
