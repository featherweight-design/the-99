import { describe, expect, it } from "vitest";
import { strategiesView, strategyCardIds, strategyCardsQuery, strategyToBuildQuery, type StoredStrategies } from "./read";

const fact = (name: string, owned = false) => ({ name, imageUri: `${name}.jpg`, owned });
const idea = {
  id: "boss-1", commanderOracleId: "boss", partnerOracleId: null, position: 1, kind: "build" as const, role: "strategy" as const,
  name: "Idea", pitch: "p", why: "w", turns: "t", early: "e", wins: "wins", catch: "c", hingeOracleId: "a",
  cards: [{ oracleId: "a", job: "does a" }, { oracleId: "gone", job: "does nothing" }], loadedAt: new Date(0),
};
const stored = (over: Partial<StoredStrategies> = {}): StoredStrategies => ({
  support: { decks: 1200, tags: [{ slug: "mill", label: "Mill", count: 9 }], line: "It mills." },
  keyCards: [{ oracleId: "a", inclusion: 20.4 }, { oracleId: "b", inclusion: 61.6 }, { oracleId: "n", inclusion: null }],
  ideas: [idea],
  cards: new Map([["a", fact("A", true)], ["b", fact("B")], ["n", fact("N")]]),
  ...over,
});
const none = { art: new Map<string, string>(), availability: new Map(), prices: new Map() };

describe("strategiesView", () => {
  it("draws the typical strategy's cards most played first, over the page's own art", () => {
    const { typical } = strategiesView(stored(), { ...none, art: new Map([["b", "mine.jpg"]]) });
    expect(typical).toMatchObject({ name: "Mill", decks: 1200, line: "It mills.", themes: [{ label: "Mill", count: 9 }] });
    expect(typical!.cards.map((c) => [c.name, c.inclusionPct, c.imageUri])).toEqual([["B", 62, "mine.jpg"], ["A", 20, "A.jpg"], ["N", null, "N.jpg"]]);
  });

  it("names an idea's hinge, and leaves out a card the catalog has lost", () => {
    const [view] = strategiesView(stored(), none).ideas;
    expect(view).toMatchObject({ id: "boss-1", hinge: "A" });
    expect(view!.cards.map((c) => [c.name, c.job])).toEqual([["A", "does a"]]);
  });

  it("says the bracket an idea needs, and sends no card's marks", () => {
    const marks = { gameChanger: false, fastMana: false, landDenial: true, extraTurn: false };
    const [view] = strategiesView(stored({ cards: new Map([["a", { ...fact("A"), marks }]]) }), none).ideas;
    expect(view!.needs).toEqual({ bracket: 5, out: 1, past: 1, of: 1, why: "lands" });
    expect(view!.cards[0]).not.toHaveProperty("marks");
    expect(strategiesView(stored(), none).ideas[0]!.needs).toBeNull();
  });

  it("has no typical strategy without EDHREC's count, or with nothing to say", () => {
    expect(strategiesView(stored({ support: null }), none).typical).toBeNull();
    expect(strategiesView(stored({ support: { decks: 3, tags: [], line: null } }), none).typical).toBeNull();
    expect(strategiesView(stored({ support: { decks: 3, tags: [], line: "Only this." } }), none).typical).toMatchObject({ name: null, line: "Only this." });
  });
});

describe("the cards' read", () => {
  it("lists every card with its ownership, and none without strategies", () => {
    expect(strategyCardIds(stored())).toEqual([{ oracleId: "a", owned: true }, { oracleId: "b", owned: false }, { oracleId: "n", owned: false }]);
    expect(strategyCardIds(null)).toEqual([]);
  });
  it("qualifies the ownership subquery's join, which Drizzle would otherwise strip", () => {
    expect(strategyCardsQuery("user_1", ["a"]).toSQL().sql).toContain('ci.oracle_id = "cards".oracle_id');
  });
});

describe("the strategy New deck carries", () => {
  it("is read for its own commander alone, never a pair's", () => {
    const { sql, params } = strategyToBuildQuery("boss", "boss-1").toSQL();
    expect(params).toEqual(["boss-1", "boss", 1]);
    expect(sql).toContain('"partner_oracle_id" is null');
  });
});
