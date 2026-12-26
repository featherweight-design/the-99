import { describe, expect, it, vi } from "vitest";

vi.mock("../../../db", () => ({ db: {} }));

import { guidedBuildCopy } from "../../copy/guided-build";
import type { PriceFact } from "../../cards/price-fact";
import { livePrices, readyReason, readyStrategies, rolesOf } from "./ready-read";

const AS_OF = new Date("2026-12-21T00:00:00Z");
const price = (cents: number): PriceFact => ({ cents, foilCents: null, etchedCents: null, asOf: AS_OF });

describe("rolesOf", () => {
  const info = new Map([
    ["sol", { name: "Sol Ring", imageUri: "own-sol" }], ["mine", { name: "Arcane Signet", imageUri: "cat-signet" }], ["odd", { name: "Odd Card", imageUri: null }],
    ["forest", { name: "Forest", imageUri: "cat-forest" }], ["temple", { name: "Temple of the False God", imageUri: "cat-temple" }], ["spare", { name: "Spare", imageUri: "own-spare" }],
  ]);

  it("groups the drafted spells by role with image, price and reason, marks kept and bought cards, and lists the lands last", () => {
    const draft = [
      { oracleId: "sol", quantity: 1, land: false, role: "ramp", reason: "Fast mana.", buy: true },
      { oracleId: "mine", quantity: 1, land: false, role: "ramp", reason: null },
      { oracleId: "odd", quantity: 1, land: false, role: null, reason: null },
      { oracleId: "forest", quantity: 30, land: true, role: "land", reason: null },
      { oracleId: "temple", quantity: 1, land: true, role: "land", reason: null },
      { oracleId: "gone", quantity: 1, land: false, role: "draw", reason: null },
    ];
    expect(rolesOf(draft, info, new Set(["mine"]), new Map([["sol", price(150)]]))).toEqual([
      { role: "ramp", cards: [
        { oracleId: "sol", name: "Sol Ring", imageUri: "own-sol", reason: "Fast mana.", kept: false, buy: true, price: price(150) },
        { oracleId: "mine", name: "Arcane Signet", imageUri: "cat-signet", reason: null, kept: true, buy: false, price: null },
      ] },
      { role: "utility", cards: [{ oracleId: "odd", name: "Odd Card", imageUri: null, reason: null, kept: false, buy: false, price: null }] },
      { role: "lands", cards: [
        { oracleId: "forest", name: "Forest", imageUri: "cat-forest", reason: null, kept: false, buy: false, price: null, quantity: 30 },
        { oracleId: "temple", name: "Temple of the False God", imageUri: "cat-temple", reason: null, kept: false, buy: false, price: null },
      ] },
    ]);
  });

  it("gives a free top-up its own line and holds every reason to 25 words", () => {
    const long = "This card draws a great many cards over the course of a long game for you, and it keeps on drawing them every single turn after that";
    const draft = [
      { oracleId: "spare", quantity: 1, land: false, role: "draw", reason: null, by: "topUp" as const },
      { oracleId: "odd", quantity: 1, land: false, role: "draw", reason: long },
    ];
    const [draw] = rolesOf(draft, info, new Set());
    expect(draw!.cards[0]!.reason).toBe(guidedBuildCopy.run.result.roles.topUp);
    expect(draw!.cards[1]!.reason).toBe("This card draws a great many cards over the course of a long game for you, and it keeps on drawing them every single turn…");
  });
});

describe("readyReason", () => {
  it("keeps a reason of 25 words or fewer as written and drops an empty one", () => {
    expect(readyReason("Ramps into the commander on turn three.")).toBe("Ramps into the commander on turn three.");
    expect(readyReason("  ")).toBeNull();
    expect(readyReason(null)).toBeNull();
  });

  it("drops a JSON close an older run stored on the end, and keeps a mana symbol", () => {
    expect(readyReason("Adds a steady damage source to the Food plan.}")).toBe("Adds a steady damage source to the Food plan.");
    expect(readyReason("Lets you cast it for {B/R}")).toBe("Lets you cast it for {B/R}");
    expect(readyReason("}")).toBeNull();
  });

  it("cuts a longer one at the cap, without a trailing comma, and marks it cut", () => {
    const words = Array.from({ length: 24 }, (_, i) => `w${i + 1}`).join(" ");
    expect(readyReason(`${words} w25, w26`)).toBe(`${words} w25…`);
  });
});

describe("livePrices", () => {
  it("marks a price that is no longer live as sold out and leaves a live one as it is", () => {
    const old = { ...price(300), asOf: new Date("2026-12-01T00:00:00Z") };
    const out = livePrices({ prices: new Map([["live", price(150)], ["old", old]]), newestAsOf: AS_OF });
    expect(out.get("live")).toEqual(price(150));
    expect(out.get("old")).toEqual({ ...old, soldOut: true });
  });
});

describe("readyStrategies", () => {
  const strategy = { id: "s", kind: "build" as const, name: "Named", pitch: "", wins: "", turns: "", early: "Ramp.", catch: "Exile.", hingeOracleId: null, cards: ["a", "b", "c", "cmdr"].map((oracleId) => ({ oracleId, job: "" })) };
  const card = (oracleId: string) => ({ oracleId, name: oracleId, imageUri: null, reason: null, kept: false, buy: false, price: null });
  const read = (why: Parameters<typeof readyStrategies>[4], pinned: string[] = []) =>
    readyStrategies([strategy], [{ role: "ramp", cards: [card("x"), card("a")] }], new Map(pinned.map((id) => [id, card(id)])), ["cmdr"], why)[0]!;

  it("counts the cards the deck holds, a row of the player's the draft left out included, and never the commander", () => {
    expect(read({}, ["c"])).toMatchObject({ of: 3, cards: [{ oracleId: "a" }, { oracleId: "c" }], early: "Ramp.", catch: "Exile." });
  });

  it("never counts a drafted card the deck had no room for", () => {
    expect(readyStrategies([strategy], [{ role: "ramp", cards: [card("a"), card("b")] }], new Map(), ["cmdr"], {}, new Set(["b"]))[0]).toMatchObject({ of: 3, cards: [{ oracleId: "a" }], out: null });
  });

  it("gives a reason only when it is every missing card's", () => {
    expect(read({ b: "owned", c: "owned" }).out).toBe("owned");
    expect(read({ b: "owned", c: "held" }).out).toBe("held");
    expect(read({ b: "price", c: "bracket" }).out).toBe("limits");
    expect(read({ b: "price", c: "unsold" }).out).toBeNull();
    expect(read({ b: "owned" }).out).toBeNull();
    expect(read({}, ["b", "c"]).out).toBeNull();
  });
});
