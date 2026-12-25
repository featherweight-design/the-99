import { beforeEach, describe, expect, it, vi } from "vitest";

const availability = vi.hoisted(() => ({ map: new Map<string, { free: number }>() }));
const prices = vi.hoisted(() => ({ map: new Map<string, unknown>(), newestAsOf: null as Date | null }));
vi.mock("../decks/availability-query", () => ({ loadAvailability: vi.fn(async () => availability.map) }));
vi.mock("../decks/price-query", () => ({ loadPrices: vi.fn(async () => ({ prices: prices.map, newestAsOf: prices.newestAsOf })) }));

import { toFocus } from "./focus-pick";
import { db } from "../../db";
import { loadPrices } from "../decks/price-query";
import { candidateQuery, FOCUS_CANDIDATES_MAX, loadFocusCandidates, planFocusCandidates, rankCandidates, readFocusCandidates, withFocusCandidates } from "./candidates";

const args = {
  store: "manapool" as const,
  userId: "u1",
  commanderOracleIds: ["c1"],
  colorIdentity: ["W", "U"],
  inDeck: new Set(["d1"]),
  limits: { capCents: null, sets: [], ownedOnly: false },
  stapleCondition: "WU",
};

describe("candidateQuery", () => {
  it("reads both sources with each subquery aliased and qualified, and leaves ownership out of an ordinary run", () => {
    const { sql } = candidateQuery(db, args).toSQL();
    // The correlated subqueries name the outer card explicitly (AGENTS.md, "a correlated subquery must alias").
    expect(sql).toContain('csc.oracle_id = "cards".oracle_id');
    expect(sql).toContain('fs.oracle_id = "cards".oracle_id');
    expect(sql).toContain('"cards"."commander_legal" = $');
    expect(sql).toContain("twin.name");
    // The candidates' themes read the verified judgement themes, so the join is there for both sources.
    expect(sql).toContain('left join "judged_labels" on "judged_labels"."oracle_id" = "cards"."oracle_id"');
    expect(sql).not.toContain("collection_items");
  });

  // Review round 1: the staples bucket is the profile's resolved one, so a deck served by the colour-count fallback
  // keeps its staples, in the membership test and the share alike.
  it("reads the staples of the bucket the profile resolved, the colour-count fallback included", () => {
    const { params } = candidateQuery(db, { ...args, colorIdentity: ["W", "U", "B"], stapleCondition: "count:3" }).toSQL();
    expect(params.filter((p) => p === "count:3")).toHaveLength(2);
    expect(params).not.toContain("WUB");
  });

  it("keeps an owned-only run to the player's own cards", () => {
    const { sql, params } = candidateQuery(db, { ...args, limits: { ...args.limits, ownedOnly: true } }).toSQL();
    expect(sql).toContain("collection_items");
    expect(params).toContain("u1");
  });
});

describe("rankCandidates", () => {
  it("orders by inclusion, then the identity's share, then the name, with no input about owning", () => {
    const row = (name: string, inclusion: number | null, stapleShare: number | null) => ({ oracleId: name, name, inclusion, stapleShare });
    const ranked = rankCandidates([row("Z low", 5, null), row("Unlisted", null, 0.5), row("B high", 40, null), row("A high", 40, null), row("Bare", null, null)]);
    expect(ranked.map((r) => r.name)).toEqual(["A high", "B high", "Z low", "Unlisted", "Bare"]);
  });
});

describe("loadFocusCandidates", () => {
  // A catalog row as the query returns it: no label row, so only a type axis can count it.
  const row = (oracleId: string, typeLine: string, inclusion: number | null, oracleText = "") => ({
    oracleId, name: `Card ${oracleId}`, manaCost: "{2}", oracleText, layout: "normal", typeLine, manaValue: 2, keywords: [],
    labels: null, labelModel: null, promptVersion: null, inputHash: null,
    verifiedThemes: null, judgedModel: null, judgedVersion: null, judgedHash: null, quantity: 1, inclusion, stapleShare: null,
  });
  const reader = (rows: ReturnType<typeof row>[]) =>
    ({ select: () => ({ from: () => ({ leftJoin: () => ({ leftJoin: () => ({ where: async () => rows }) }) }) }) }) as unknown as Parameters<typeof loadFocusCandidates>[1];
  const base = { ...args, deckId: "deck", focus: "artifacts" as const, roleBasis: "classifier" as const };

  beforeEach(() => {
    availability.map = new Map();
    prices.map = new Map();
    prices.newestAsOf = null;
  });

  it("keeps only cards on the focus, ranked, with their roles", async () => {
    const out = await loadFocusCandidates(base, reader([
      row("sorcery", "Sorcery", 90),
      row("low", "Artifact", 5),
      row("rock", "Artifact", 50, "{T}: Add {C}."),
      row("land", "Artifact Land", 99),
    ]));
    expect(out.map((c) => c.oracleId)).toEqual(["rock", "low"]);
    expect(out[0].roles).toContain("ramp");
  });

  it("prices the candidates at the reader's store", async () => {
    vi.mocked(loadPrices).mockClear();
    // A cap, so the price read runs: with no cap nothing is priced.
    await loadFocusCandidates({ ...base, limits: { ...base.limits, capCents: 1000 }, store: "tcgplayer" }, reader([row("rock", "Artifact", 50, "{T}: Add {C}.")]));
    expect(vi.mocked(loadPrices).mock.calls.map((c) => c[3])).toEqual(["tcgplayer"]);
  });

  it("drops an owned-only card with no free copy, and a card over the cap", async () => {
    availability.map = new Map([["claimed", { free: 0 }], ["free", { free: 1 }]]);
    const asOf = new Date("2026-10-22");
    prices.newestAsOf = asOf;
    prices.map = new Map([["dear", { cents: 5000, foilCents: null, etchedCents: null, asOf }]]);
    const out = await loadFocusCandidates(
      { ...base, limits: { capCents: 1000, sets: [], ownedOnly: true } },
      reader([row("claimed", "Artifact", 80), row("dear", "Artifact", 70), row("free", "Artifact", 60)]),
    );
    expect(out.map((c) => c.oracleId)).toEqual(["free"]);
  });

  it("sends at most the cap, and nothing for a deck with no commander", async () => {
    const many = Array.from({ length: FOCUS_CANDIDATES_MAX + 5 }, (_, i) => row(`a${i}`, "Artifact", 100 - i));
    expect(await loadFocusCandidates(base, reader(many))).toHaveLength(FOCUS_CANDIDATES_MAX);
    expect(await loadFocusCandidates({ ...base, commanderOracleIds: [] }, reader(many))).toEqual([]);
  });

  it("takes two picks in turn, says which each card counts toward, and stays within the cap", async () => {
    const two = { ...base, focus: toFocus(["artifacts", "enchantments"])! };
    const many = Array.from({ length: FOCUS_CANDIDATES_MAX + 5 }, (_, i) => row(`a${i}`, "Artifact", 100 - i));
    const { cards, complete } = await readFocusCandidates(two, reader([...many, row("e1", "Enchantment", 2), row("both", "Artifact Enchantment", 1)]));
    expect(cards.slice(0, 4).map((c) => c.oracleId)).toEqual(["a0", "e1", "a1", "both"]);
    expect(cards[0].toward).toEqual(["artifacts"]);
    expect(cards[3].toward).toEqual(["artifacts", "enchantments"]);
    expect(cards).toHaveLength(FOCUS_CANDIDATES_MAX);
    expect(complete).toBe(false);
    // One pick says nothing of it: its prompt is what it was.
    expect((await readFocusCandidates(base, reader(many))).cards[0]).not.toHaveProperty("toward");
  });

  // Review: an owned-only v2 run joins these to its shortlist, and a list cut at its cap is not every card that fits.
  it("is complete only when it stopped short of its cap", async () => {
    const many = Array.from({ length: FOCUS_CANDIDATES_MAX + 5 }, (_, i) => row(`a${i}`, "Artifact", 100 - i));
    expect((await readFocusCandidates(base, reader(many))).complete).toBe(false);
    expect((await readFocusCandidates(base, reader(many.slice(0, 3)))).complete).toBe(true);
  });

  // Review round 1: roles by the profile's own rules, so a listed role is one the addition moves in its counts.
  it("reads a candidate's roles off its front face, as the profile counts them", async () => {
    // A transform card whose BACK face taps for mana: the profile does not count it as ramp.
    const transform = { ...row("dfc", "Artifact", 50, "Draw a card.\n//\n{T}: Add {C}."), layout: "transform" };
    const [card] = await loadFocusCandidates(base, reader([transform]));
    expect(card.roles).not.toContain("ramp");
  });

  // THE ONE ROLE RULE (role-targets PR 3): on the labels basis an unlabeled candidate lists only the
  // classifier's single first role, the one its addition moves in the profile's counts.
  it("lists an unlabeled candidate's single first role on the labels basis", async () => {
    const both = row("both", "Artifact", 50, "When this enters, destroy target creature. Draw a card.");
    const [byText] = await loadFocusCandidates(base, reader([both]));
    expect(byText.roles).toEqual(["draw", "removal"]);
    const [byLabel] = await loadFocusCandidates({ ...base, roleBasis: "labels" }, reader([both]));
    expect(byLabel.roles).toEqual(["draw"]);
  });

});

describe("withFocusCandidates", () => {
  // Review round 1: on an owned-only run every addition must come from the shortlist, so a focus candidate the
  // shortlist missed (a staple-only card, or one past its cap) joins it, after the shortlist's own order.
  it("adds the candidates the owned shortlist lacks, keeping its order and never repeating one", () => {
    const shortlist = [{ oracleId: "a", name: "A", typeLine: "Artifact" }, { oracleId: "b", name: "B", typeLine: "Artifact" }];
    const candidates = [
      { oracleId: "b", name: "B", typeLine: "Artifact", roles: [] },
      { oracleId: "staple", name: "Staple", typeLine: "Artifact", roles: ["ramp"] },
    ];
    expect(withFocusCandidates(shortlist, candidates).map((c) => c.oracleId)).toEqual(["a", "b", "staple"]);
  });

  it("carries a joined candidate's rules text, so the prompt lists it beside the card", () => {
    const joined = withFocusCandidates([], [{ oracleId: "s", name: "S", typeLine: "Artifact", roles: [], text: "{T}: Add {C}." }]);
    expect(joined).toEqual([{ oracleId: "s", name: "S", typeLine: "Artifact", text: "{T}: Add {C}." }]);
  });
});

describe("planFocusCandidates", () => {
  type Limits = Parameters<typeof planFocusCandidates>[0];
  const limits: Limits = { capCents: null, sets: [], ownedOnly: true };
  const staple = { oracleId: "staple", name: "Staple", typeLine: "Artifact", roles: [] };
  const buyable = { oracleId: "buy", name: "Buy", typeLine: "Artifact", roles: [] };
  const load = (l: Limits) => Promise.resolve(l.ownedOnly ? [staple] : [buyable]);

  // Review round 2: an empty commander shortlist with an owned, free, on-focus staple is not "nothing owned fits".
  it("keeps an owned-only run owned when only a focus candidate fits", async () => {
    expect(await planFocusCandidates(limits, [], load)).toEqual({ candidates: [staple], shortlist: [{ oracleId: "staple", name: "Staple", typeLine: "Artifact" }], ownedNone: false });
  });

  it("falls back to cards to buy only when the shortlist and the owned candidates are both empty", async () => {
    const none = (l: Limits) => Promise.resolve(l.ownedOnly ? [] : [buyable]);
    expect(await planFocusCandidates(limits, [], none)).toEqual({ candidates: [buyable], shortlist: undefined, ownedNone: true });
  });

  // Suggested changes v2 (spec §4) has no owned-only fallback: nothing owned fits stays nothing, never cards to buy.
  it("keeps the owned rule when the run has no buy fallback, even with nothing owned to offer", async () => {
    const none = (l: Limits) => Promise.resolve(l.ownedOnly ? [] : [buyable]);
    expect(await planFocusCandidates(limits, [], none, { buyFallback: false })).toEqual({ candidates: [], shortlist: [], ownedNone: false });
  });

  it("reads an ordinary run's candidates under its own limits and leaves the shortlist alone", async () => {
    expect(await planFocusCandidates({ ...limits, ownedOnly: false }, undefined, load)).toEqual({ candidates: [buyable], shortlist: undefined, ownedNone: false });
  });
});
