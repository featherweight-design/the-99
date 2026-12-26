import { afterEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => ({ rows: vi.fn(), baseline: vi.fn() }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../sentry/survived", () => ({ reportSurvived: vi.fn() }));
vi.mock("../strategy/run", () => ({ cardRowsQuery: (...a: unknown[]) => read.rows(...a) }));
vi.mock("../strategy/load", () => ({ loadStrategyBaseline: () => read.baseline(), toStrategyCard: (row: object) => row }));

import type { LabelTheme } from "../labels/types";
import { catalogBaseline, type KeyedStrategyCard } from "../strategy/score";
import type { SynopsisFacts } from "../synopsis/facts";
import { betterPlan, gapsIn, groupsOf, readGroups, type DeckGroup } from "./groups";
import type { WinPlan } from "./plan";

type Counted = KeyedStrategyCard & { layout?: string };
const some = (id: string, n: number, typeLine: string, themes: LabelTheme[] = [], layout = "normal"): Counted[] =>
  Array.from({ length: n }, (_, i) => ({ oracleId: `${id}${i}`, typeLine, manaValue: 3, keywords: [], themes, quantity: 1, layout }));
const names = (cards: readonly Counted[]) => new Map(cards.map((c) => [c.oracleId, `Card ${c.oracleId}`]));

// A catalog where every theme and type here is rare, so a deck with a handful is far above it.
const baseline = catalogBaseline([
  ...some("elf", 10, "Creature — Elf"), ...some("human", 10, "Creature — Human"), ...some("goad", 10, "Instant", ["goad"]), ...some("mill", 10, "Instant", ["mill"]),
  ...some("drain", 10, "Instant", ["drain"]), ...some("theft", 10, "Instant", ["theft"]), ...some("evasion", 10, "Instant", ["evasion"]), ...some("rest", 930, "Sorcery"),
]);
const groups = (cards: Counted[]) => groupsOf(cards, names(cards), baseline);
const mains = (cards: Counted[]) => groups(cards).filter((g) => g.main).map((g) => g.cards[0].oracleId.replace(/\d+$/, ""));

describe("groupsOf", () => {
  it("counts the deck's cards by what they do, and asks for the ones that are a strategy", () => {
    const deck = [...some("goad", 7, "Instant", ["goad"]), ...some("rest", 53, "Sorcery")];
    const [goad] = groups(deck);
    expect(goad.main).toBe(true);
    expect(goad.cards).toHaveLength(7);
    expect(goad.cards[0]).toEqual({ oracleId: "goad0", name: "Card goad0" });
  });

  it("shows what helps any plan along, and never asks for it", () => {
    const deck = [...some("evasion", 20, "Instant", ["evasion"]), ...some("rest", 40, "Sorcery")];
    expect(groups(deck)).toEqual([expect.objectContaining({ copies: 20, main: false, support: true })]);
  });

  it("does not let support stand in a strategy's place", () => {
    const deck = [...some("evasion", 20, "Artifact Enchantment", ["evasion"]), ...some("goad", 7, "Instant", ["goad"]), ...some("rest", 33, "Sorcery")];
    expect(groups(deck).findIndex((g) => g.main)).toBe(3);
    expect(mains(deck)).toEqual(["goad"]);
  });

  it("counts a card as often as the deck holds it", () => {
    const deck = [{ ...some("elf", 1, "Creature — Elf")[0], quantity: 30 }, ...some("rest", 30, "Sorcery")];
    expect(groups(deck)).toEqual([expect.objectContaining({ copies: 30, main: true, cards: [{ oracleId: "elf0", name: "Card elf0" }] })]);
  });

  it("asks for three at most, and one creature type at most", () => {
    const four = [...some("goad", 12, "Instant", ["goad"]), ...some("mill", 11, "Instant", ["mill"]), ...some("drain", 10, "Instant", ["drain"]), ...some("theft", 9, "Instant", ["theft"]), ...some("rest", 18, "Sorcery")];
    expect(mains(four)).toEqual(["goad", "mill", "drain"]);
    const types = [...some("elf", 20, "Creature — Elf"), ...some("human", 15, "Creature — Human"), ...some("rest", 25, "Sorcery")];
    expect(mains(types)).toEqual(["elf"]);
  });

  it("asks for the cards that turn into something else, which no label counts", () => {
    const deck = (n: number) => [...some("turn", n, "Sorcery", [], "transform"), ...some("rest", 60 - n, "Sorcery")];
    expect(mains(deck(12))).toEqual(["turn"]);
    expect(mains(deck(11))).toEqual([]);
    expect(mains([...some("turn", 12, "Instant // Land", [], "modal_dfc"), ...some("rest", 48, "Sorcery")])).toEqual([]);
  });

  it("asks for the cards that choose the top of the library, when the commander uses it", () => {
    const setUp = some("top", 4, "Instant").map((c) => ({ ...c, oracleText: "Scry 2, then draw a card." }));
    const digs = some("dig", 6, "Instant").map((c) => ({ ...c, oracleText: "Look at the top seven cards of your library. Put two into your hand and the rest on the bottom in any order." }));
    const deck = [...setUp, ...digs, ...some("rest", 50, "Sorcery")];
    const main = (cards: Counted[], text: string) => groupsOf(cards, names(cards), baseline, text).filter((g) => g.main).map((g) => g.copies);
    expect(main(deck, "Reveal the top card of your library and put that card into your hand.")).toEqual([4]);
    expect(main(deck, "Flying")).toEqual([]);
    expect(main(deck.slice(1), "Reveal the top card of your library.")).toEqual([]);
    for (const uses of ["Exile the top card of each player's library.", "Exile the top two cards of your library.", "Each player exiles the top card of their library."]) expect(main(deck, uses), uses).toEqual([4]);
    for (const not of ["Exile the top card of that player's library.", "Each opponent exiles the top card of their library.", "Put a card from your hand on top of your library.", "Scry 1. (Look at the top card of your library.)"]) expect(main(deck, not), not).toEqual([]);
  });

  it("counts a tutor to the top, and takes no strategy's place for them", () => {
    const tutors = some("tutor", 4, "Instant").map((c) => ({ ...c, oracleText: "Search your library for a card, then shuffle and put that card on top. You lose 2 life." }));
    const deck = [...tutors, ...some("goad", 12, "Instant", ["goad"]), ...some("mill", 11, "Instant", ["mill"]), ...some("drain", 10, "Instant", ["drain"]), ...some("rest", 23, "Sorcery")];
    expect(groupsOf(deck, names(deck), baseline, "Reveal the top card of your library.").filter((g) => g.main).map((g) => g.copies)).toEqual([4, 12, 11, 10]);
  });

  it("counts nothing in a list too small to read", () => {
    expect(groups(some("goad", 20, "Instant", ["goad"]))).toEqual([]);
  });
});

describe("readGroups", () => {
  const facts = { commanders: ["Boss"], cards: [{ oracleId: "boss", name: "Boss", quantity: 1 }, { oracleId: "gift", name: "Gift", quantity: 1 }] } as unknown as SynopsisFacts;
  afterEach(() => { vi.restoreAllMocks(); });

  it("reads the deck without its commander", async () => {
    read.rows.mockResolvedValue([]);
    read.baseline.mockResolvedValue(baseline);
    expect(await readGroups(facts)).toEqual([]);
    expect(read.rows).toHaveBeenCalledWith(expect.anything(), ["gift"]);
  });

  it("reads what the commander uses off its own card", async () => {
    const held = [...some("top", 4, "Instant").map((c) => ({ ...c, oracleText: "Scry 2." })), ...some("rest", 50, "Sorcery")];
    read.rows.mockResolvedValue(held);
    read.baseline.mockResolvedValue(baseline);
    const cards = [{ oracleId: "boss", name: "Boss", quantity: 1, oracleText: "Reveal the top card of your library." }, ...held.map((c) => ({ oracleId: c.oracleId, name: c.oracleId, quantity: 1 }))];
    const [first] = await readGroups({ commanders: ["Boss"], cards } as unknown as SynopsisFacts);
    expect(first).toMatchObject({ copies: 4, main: true });
  });

  it("is empty when the labels cannot be read, so the plan is still written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    read.rows.mockRejectedValue(new Error("down"));
    expect(await readGroups(facts)).toEqual([]);
  });
});

const card = (oracleId: string) => ({ oracleId, name: oracleId });
const group = (name: string, ids: string[], main = true): DeckGroup => ({ name, cards: ids.map(card), copies: ids.length, main });
const plan = (...parts: string[][]): WinPlan => ({ text: "It wins.", parts: parts.map((ids, i) => ({ label: `Part ${i}`, cards: ids.map(card) })) });

describe("gapsIn", () => {
  const goad = group("Goad", ["g1", "g2", "g3", "g4", "g5"]);

  it("names a main group no part carries, and lets one passing card stand for nothing", () => {
    expect(gapsIn(plan(["a", "b"], ["c", "g1", "d"]), [goad])).toEqual([goad]);
    expect(gapsIn(plan(["a", "b"], ["c", "d"]), [{ ...goad, main: false }])).toEqual([]);
  });

  it("counts a group as covered by a part mostly made of it, or by two of its cards anywhere", () => {
    expect(gapsIn(plan(["a", "b"], ["g1"]), [goad])).toEqual([]);
    expect(gapsIn(plan(["a", "b", "g1"], ["c", "d", "g2"]), [goad])).toEqual([]);
  });

  it("counts a group as covered when a covered one holds most of its cards", () => {
    expect(gapsIn(plan(["g1", "g2"], ["a"]), [goad, group("Forced fights", ["g3", "g4", "x"])])).toEqual([]);
    expect(gapsIn(plan(["g1", "g2"], ["a"]), [goad, group("Mill", ["g3", "x", "y"])]).map((g) => g.name)).toEqual(["Mill"]);
  });
});

describe("betterPlan", () => {
  const goad = group("Goad", ["g1", "g2", "g3"]);
  const draft = plan(["a"], ["b"]);

  it("takes the second try only when it leaves out less", () => {
    const second = plan(["a"], ["g1", "g2"]);
    expect(betterPlan(draft, second, [goad])).toBe(second);
    expect(betterPlan(draft, plan(["c"], ["d"]), [goad])).toBe(draft);
    expect(betterPlan(draft, null, [goad])).toBe(draft);
  });
});
