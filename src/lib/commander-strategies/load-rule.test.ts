import { describe, expect, it } from "vitest";
import { catalogByName, planStrategies, strategyMisfit, type CatalogCard, type WrittenCommander } from "./load-rule";

const card = (name: string, colors: string[] = [], commanderLegal = true): CatalogCard => ({ oracleId: `id-${name}`, name, colorIdentity: colors, commanderLegal });
const extras = Array.from({ length: 10 }, (_, i) => card(`Card ${i}`, ["R"]));
const catalog = [
  card("Boss", ["R"]), card("Aide", ["W"]), card("Blue Card", ["U"]), card("Banned Card", ["R"], false),
  card("Front // Back", ["R"]), ...extras,
];
const find = catalogByName(catalog);
const named = (names: string[]) => names.map((name) => ({ name, job: ` does ${name} ` }));
const draft = (over: Partial<WrittenCommander["ideas"][number]> = {}) => ({
  name: "Idea", pitch: "p", why: "w", turns: "t", early: "e", wins: "wins", catch: "c", kind: "build", role: "strategy", cards: named(extras.map((c) => c.name)), ...over,
});
const ok = (n: number, over: Partial<WrittenCommander["check"][number]> = {}) => ({ n, verdict: "fix", sound: true, hinge: null, ...over });
const one = (ideas: WrittenCommander["ideas"], check: WrittenCommander["check"], name = "Boss") => planStrategies([{ name, ideas, check }], find);

describe("planStrategies", () => {
  it("takes the check's corrections over the writing, and keeps a field the check left empty", () => {
    const { rows } = one([draft()], [ok(1, { why: "corrected", pitch: null, early: "", hinge: "Card 3" })]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "boss-1", why: "corrected", pitch: "p", early: "e", position: 1, hingeOracleId: "id-Card 3" });
    expect(rows[0]!.cards[0]).toEqual({ oracleId: "id-Card 0", job: "does Card 0" });
  });

  it("never stores a strategy the check called unsound", () => {
    const { rows, refused } = one([draft(), draft()], [ok(1, { sound: false }), ok(2, { verdict: "drop" })]);
    expect(rows).toEqual([]);
    expect(refused).toHaveLength(2);
  });

  it("leaves out a card that is missing, not legal or off color, and the commander itself, and says which", () => {
    const { rows, refused } = one([draft({ cards: named(["Nope", "Banned Card", "Blue Card", "Boss", "Card 0", ...extras.map((c) => c.name)]) })], [ok(1)]);
    expect(rows[0]!.cards.map((c) => c.oracleId)).toEqual(extras.map((c) => c.oracleId));
    expect(refused).toEqual([
      "Boss, Idea: left out Nope, not in the catalog",
      "Boss, Idea: left out Banned Card, not legal",
      "Boss, Idea: left out Blue Card, outside its colors",
      "Boss, Idea: left out Boss, it is the commander",
      "Boss, Idea: left out Card 0, named twice",
    ]);
  });

  it("refuses a strategy whose hinge isn't one of its cards", () => {
    const { rows, refused } = one([draft()], [ok(1, { hinge: "Banned Card" })]);
    expect(rows).toEqual([]);
    expect(refused).toEqual(["Boss, Idea: leans on Banned Card, which isn't one of its cards"]);
  });

  it("names a strategy nobody checked, and still lists a commander left with none", () => {
    const { commanders, rows, refused } = one([draft()], []);
    expect(rows).toEqual([]);
    expect(refused).toEqual(["Boss, Idea: never checked"]);
    expect(commanders).toEqual([{ commanderOracleId: "id-Boss", partnerOracleId: null }]);
  });

  it("takes neither of two answers for one strategy", () => {
    const { rows, refused } = one([draft()], [ok(1), ok(1, { sound: false })]);
    expect(rows).toEqual([]);
    expect(refused).toEqual(["Boss, Idea: checked more than once", "Boss, Idea: checked more than once"]);
  });

  it("refuses an unknown kind, an empty field, and a check with nothing written", () => {
    expect(one([draft({ kind: "other" })], [ok(1)]).refused).toEqual(["Boss, Idea: unknown kind or role (other, strategy)"]);
    expect(one([draft({ why: " " })], [ok(1)]).refused).toEqual(["Boss, Idea: nothing written for why"]);
    expect(one([draft()], [ok(1), ok(2)]).refused).toEqual(["Boss, 2: checked but never written"]);
  });

  it("stores the check's kind, role and cards over the writing's", () => {
    const { rows } = one([draft()], [ok(1, { kind: "add", role: "flex", cards: named(["Card 1", "Card 2", "Card 3", "Card 4"]) })]);
    expect(rows[0]).toMatchObject({ kind: "add", role: "flex" });
    expect(rows[0]!.cards.map((c) => c.oracleId)).toEqual(["id-Card 1", "id-Card 2", "id-Card 3", "id-Card 4"]);
  });

  it("refuses a strategy with more cards than one Suggested changes run can bring in", () => {
    const many = Array.from({ length: 21 }, (_, i) => card(`Many ${i}`, ["R"]));
    const cards = named(many.map((c) => c.name));
    const { rows, refused } = planStrategies([{ name: "Boss", ideas: [draft({ cards })], check: [ok(1)] }], catalogByName([...catalog, ...many]));
    expect(rows).toEqual([]);
    expect(refused).toEqual(["Boss, Idea: 21 cards, over 20"]);
  });

  it("refuses a strategy with too few cards left, by its kind", () => {
    const five = named(extras.slice(0, 5).map((c) => c.name));
    expect(one([draft({ cards: five })], [ok(1)]).rows).toEqual([]);
    expect(one([draft({ cards: five, kind: "add" })], [ok(1)]).rows).toHaveLength(1);
  });

  it("puts whole decks first and holds a commander to three", () => {
    const ideas = [draft({ name: "A", kind: "add" }), draft({ name: "B", kind: "add" }), draft({ name: "C" }), draft({ name: "D", kind: "add" })];
    const { rows, refused } = one(ideas, [ok(1), ok(2), ok(3), ok(4)]);
    expect(rows.map((r) => [r.name, r.position])).toEqual([["C", 1], ["A", 2], ["B", 3]]);
    expect(refused).toEqual(["Boss, D: over 3 for one commander"]);
  });

  it("stores a pair smaller id first, in both commanders' colors", () => {
    const { rows } = one([draft({ cards: named([...extras.map((c) => c.name), "Aide"]) })], [ok(1)], "Boss + Aide");
    expect(rows[0]).toMatchObject({ id: "boss-aide-1", commanderOracleId: "id-Aide", partnerOracleId: "id-Boss" });
    expect(rows[0]!.cards).toHaveLength(10);
  });

  it("refuses a commander the catalog lacks, or one written twice", () => {
    expect(one([draft()], [ok(1)], "Nobody").refused).toEqual(["Nobody: not a commander the catalog holds"]);
    expect(one([draft()], [ok(1)], "Banned Card").refused).toEqual(["Banned Card: Banned Card isn't legal"]);
    const w = { name: "Boss", ideas: [draft()], check: [ok(1)] };
    const twice = planStrategies([w, w], find);
    expect(twice.rows).toHaveLength(1);
    expect(twice.refused).toEqual(["Boss: written twice in this file"]);
  });
});

describe("catalogByName", () => {
  it("finds a front face, takes the legal card of a shared name, and guesses between no two legal ones", () => {
    expect(find("front")?.name).toBe("Front // Back");
    const legal = { ...card("Twin"), oracleId: "legal" };
    const other = { ...card("Twin", [], false), oracleId: "other" };
    expect(catalogByName([legal, other])("Twin")?.oracleId).toBe("legal");
    expect(catalogByName([legal, { ...other, commanderLegal: true }])("Twin")).toBeNull();
  });
});

describe("strategyMisfit", () => {
  const at = new Map(catalog.map((c) => [c.oracleId, c]));
  const row = (cards: string[], commanderOracleId = "id-Boss") => ({ commanderOracleId, partnerOracleId: null, cards: cards.map((n) => ({ oracleId: `id-${n}`, job: "" })) });
  it("passes a strategy whose cards all fit there, and refuses any other", () => {
    expect(strategyMisfit(row(["Card 0"]), at)).toBeNull();
    expect(strategyMisfit(row(["Card 0"], "id-Nobody"), at)).toBe("its commander is missing there");
    expect(strategyMisfit(row(["Card 0"], "id-Banned Card"), at)).toBe("its commander isn't legal there");
    expect(strategyMisfit(row(["Card 0", "Banned Card", "Blue Card", "Gone"]), at)).toMatch(/^3 of its cards/);
  });
});
