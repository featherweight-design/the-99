import { describe, expect, it } from "vitest";

import type { WordsChip } from "../../words/rules";
import { budgetCardCap, DRAFT_POOL_MAX, REACH_SHOWN_MAX, shapePool, type PoolInRow, type PoolRules } from "./pool";

const row = (id: string, over: Partial<PoolInRow> = {}): PoolInRow => ({
  oracleId: id, name: id, manaCost: "{1}{G}", typeLine: "Creature — Elf", oracleText: null, keywords: [], cmc: 2,
  inclusion: 10, gameChanger: false, fastMana: false, theme: false, inDeck: false, spare: false, held: false, cents: 100, ...over,
});
const rules = (over: Partial<PoolRules> = {}): PoolRules => ({ mode: "cap", bracket: 3, chips: [], inSets: null, ...over });
const chip = (kind: "keep" | "avoid", oracleId: string): WordsChip => ({ id: `card:${oracleId}`, hard: true, label: "", rule: { kind, oracleId, name: oracleId } });
const ids = (cards: { oracleId: string }[]) => cards.map((c) => c.oracleId);

describe("shapePool", () => {
  it("prices a spare copy at $0 and a held copy as a buy, and Only cards I own takes spares alone", () => {
    const rows = [row("spare", { spare: true, cents: 500 }), row("held", { held: true, cents: 500 }), row("buy", { cents: 500 }), row("mine", { inDeck: true, spare: true })];
    const cap = shapePool(rows, rules());
    expect(cap.map((c) => [c.oracleId, c.source, c.cents])).toEqual(
      expect.arrayContaining([["spare", "spare", 0], ["held", "held", 500], ["buy", "buy", 500], ["mine", "deck", 0]]),
    );
    expect(ids(shapePool(rows, rules({ mode: "owned" }))).sort()).toEqual(["mine", "spare"]);
  });

  it("caps every buy at $12 in Buy some, and only held copies in a budget", () => {
    const rows = [row("dear", { cents: 3000 }), row("dearHeld", { held: true, cents: 3000 }), row("unpriced", { cents: null })];
    expect(ids(shapePool(rows, rules({ mode: "cap" })))).toEqual([]);
    expect(ids(shapePool(rows, rules({ mode: "budget" })))).toEqual(["dear"]);
  });

  it("follows the chips: Avoid takes a card out, Keep forces one in at its price, Sets keep lands", () => {
    const rows = [row("a"), row("k", { cents: 3000 }), row("off"), row("land", { typeLine: "Land" })];
    const shaped = shapePool(rows, rules({ chips: [chip("avoid", "a"), chip("keep", "k")], inSets: new Set(["a", "k"]) }));
    expect(ids(shaped)).toEqual(["k", "land"]);
    expect(shaped[0]).toMatchObject({ keep: true, cents: 3000 });
  });

  it("keeps a strategy's cards as the app's own, and leaves the player's Keep card theirs", () => {
    const rows = [row("s", { inclusion: null }), row("k"), row("gc", { gameChanger: true })];
    const shaped = shapePool(rows, rules({ bracket: 2, strategyCards: new Set(["s", "k"]), chips: [chip("keep", "k")] }));
    expect(shaped.map((c) => [c.oracleId, c.keep, c.strategy])).toEqual(expect.arrayContaining([["s", true, true], ["k", true, undefined]]));
    expect(shaped).toHaveLength(2);
  });

  it("keeps an unowned Keep card out of Only cards I own, and lands beside the spell cap", () => {
    expect(ids(shapePool([row("k", { cents: 3000 })], rules({ mode: "owned", chips: [chip("keep", "k")] })))).toEqual([]);
    const rows = [...Array.from({ length: DRAFT_POOL_MAX + 5 }, (_, i) => row(`c${i}`, { inclusion: 100 })), row("land", { typeLine: "Land", inclusion: 0 })];
    expect(ids(shapePool(rows, rules()))).toContain("land");
  });

  it("always shows the deck's own cards, whatever their rank", () => {
    const rows = [...Array.from({ length: DRAFT_POOL_MAX + 5 }, (_, i) => row(`c${i}`, { inclusion: 100 })), row("mine", { inDeck: true, spare: true, inclusion: null })];
    const shaped = shapePool(rows, rules());
    expect(shaped).toHaveLength(DRAFT_POOL_MAX);
    expect(shapePool(rows, rules({ poolMax: 10 }))).toHaveLength(10);
    expect(ids(shaped)).toContain("mine");
  });

  it("always shows the cheap protection a theme would rank out: free first in rank, never a game changer (Hugh's Thranduil, 2026-12-22)", () => {
    const shroud = "Equipped creature has haste and shroud.\nEquip {0}";
    const rows = [
      ...Array.from({ length: DRAFT_POOL_MAX + 5 }, (_, i) => row(`elf${i}`, { theme: true, inclusion: 100 })),
      row("greaves", { spare: true, oracleText: shroud, typeLine: "Artifact — Equipment" }),
      row("cheap", { cents: 300, oracleText: "Permanents you control gain hexproof and indestructible until end of turn.", typeLine: "Instant" }),
      row("dear", { cents: 900, oracleText: shroud, typeLine: "Artifact — Equipment" }),
      row("self", { spare: true, oracleText: "This creature has hexproof." }),
      row("gcProt", { spare: true, gameChanger: true, oracleText: shroud }),
    ];
    const shown = ids(shapePool(rows, rules({ mode: "budget", bracket: 4 })));
    expect(shown).toEqual(expect.arrayContaining(["greaves", "cheap"]));
    expect(shown).not.toContain("dear");
    expect(shown).not.toContain("self");
    expect(ids(shapePool(rows, rules({ mode: "owned", bracket: 4 })))).toContain("greaves");
  });

  it("leaves game changers out where the bracket allows none", () => {
    const rows = [row("gc", { gameChanger: true }), row("x")];
    expect(ids(shapePool(rows, rules({ bracket: 2 })))).toEqual(["x"]);
    expect(ids(shapePool(rows, rules({ bracket: 3 }))).sort()).toEqual(["gc", "x"]);
  });

  it("offers mass land denial only at Unlimited and extra turns only from High-Power, unless the player keeps one", () => {
    const rows = [row("mld", { landDenial: true }), row("turn", { extraTurn: true }), row("x")];
    expect(ids(shapePool(rows, rules({ bracket: 3 })))).toEqual(["x"]);
    expect(ids(shapePool(rows, rules({ bracket: 4 }))).sort()).toEqual(["turn", "x"]);
    expect(ids(shapePool(rows, rules({ bracket: 5 }))).sort()).toEqual(["mld", "turn", "x"]);
    expect(ids(shapePool(rows, rules({ bracket: 3, chips: [chip("keep", "mld"), chip("keep", "turn")] }))).sort()).toEqual(["mld", "turn", "x"]);
  });

  it("ranks keep, then theme, then inclusion, and bounds the list", () => {
    const rows = Array.from({ length: DRAFT_POOL_MAX + 20 }, (_, i) => row(`c${i}`, { inclusion: i }));
    rows.push(row("t", { theme: true, inclusion: 0 }));
    const shaped = shapePool(rows, rules());
    expect(shaped).toHaveLength(DRAFT_POOL_MAX);
    expect(shaped[0].oracleId).toBe("t");
    expect(shaped[1].oracleId).toBe(`c${DRAFT_POOL_MAX + 19}`);
  });
  it("ranks cards the index does not list by how widely they are played, never by name", () => {
    const rows = [row("Aardvark", { inclusion: null, spare: true }), row("Zealot", { inclusion: null, spare: true, edhrecRank: 40 }), row("Middling", { inclusion: null, spare: true, edhrecRank: 900 }), row("Indexed", { spare: true })];
    expect(ids(shapePool(rows, rules({ mode: "owned" })))).toEqual(["Indexed", "Zealot", "Middling", "Aardvark"]);
  });

  it("always shows the cards that reach the bracket, the best-ranked of them, past the cap", () => {
    const rows = [
      ...Array.from({ length: DRAFT_POOL_MAX }, (_, i) => row(`c${i}`, { inclusion: 100 })),
      ...Array.from({ length: REACH_SHOWN_MAX + 2 }, (_, i) => row(`gc${i}`, { inclusion: 1, gameChanger: true, cents: 500 })),
      row("turn", { inclusion: 1, extraTurn: true }),
    ];
    const b4 = ids(shapePool(rows, rules({ bracket: 4 })));
    expect(b4.filter((id) => id.startsWith("gc") || id === "turn")).toHaveLength(REACH_SHOWN_MAX);
    expect(b4).toHaveLength(DRAFT_POOL_MAX);
    const b3 = ids(shapePool(rows, rules({ bracket: 3 })));
    expect(b3).toContain("gc0");
    expect(b3).not.toContain("turn");
    expect(ids(shapePool(rows, rules({ bracket: 2 }))).some((id) => id.startsWith("gc"))).toBe(false);
    // The pool card carries its extra-turn mark to the prompt.
    expect(shapePool([row("turn", { extraTurn: true })], rules({ bracket: 4 }))[0].extraTurn).toBe(true);
  });
});

describe("Budget's per-card cap (Hugh, 2026-12-22)", () => {
  it("is $25, or 15% of the budget when that is more", () => {
    expect(budgetCardCap(10000)).toBe(2500);
    expect(budgetCardCap(20000)).toBe(3000);
  });

  it("leaves out a buy past the cap, keeps one that reaches the bracket as route-only, and never caps a Keep card or a spare", () => {
    const rows = [row("dear", { cents: 6400 }), row("dearGc", { cents: 6400, gameChanger: true }), row("kept", { cents: 6400 }), row("mine", { spare: true, cents: 6400 }), row("fine", { cents: 2400 }), row("dearFast", { cents: 6400, fastMana: true })];
    const shaped = shapePool(rows, rules({ mode: "budget", bracket: 4, cardCapCents: 2500, chips: [chip("keep", "kept")] }));
    // Fast mana past the cap stays too: it is High-Power's last-resort route.
    expect(ids(shaped).sort()).toEqual(["dearFast", "dearGc", "fine", "kept", "mine"]);
    expect(shaped.find((c) => c.oracleId === "dearGc")).toMatchObject({ overCap: true });
    expect(shaped.filter((c) => c.overCap).map((c) => c.oracleId).sort()).toEqual(["dearFast", "dearGc"]);
  });
});

describe("the reach quota under Budget's cap", () => {
  it("shows the bracket cards within the cap before those past it", () => {
    const dear = Array.from({ length: REACH_SHOWN_MAX }, (_, i) => row(`dear${i}`, { gameChanger: true, cents: 9000, inclusion: 900 }));
    const cheap = row("cheapGc", { gameChanger: true, cents: 800, inclusion: 0 });
    const filler = Array.from({ length: DRAFT_POOL_MAX }, (_, i) => row(`f${i}`, { inclusion: 500 }));
    const shaped = shapePool([...dear, cheap, ...filler], rules({ mode: "budget", bracket: 4, cardCapCents: 2500 }));
    expect(ids(shaped)).toContain("cheapGc");
  });
});
