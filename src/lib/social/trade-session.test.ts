import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { keepRead, keptRead, noteReader } from "../session/session-reads";
import type { TradeListRow, TradeView } from "./trade-reads";
import { confirmKey, dropTrade, keptStands, tradeKey, tradeSheetKey } from "./trade-session";

const card = (name: string) => ({ oracleId: name, name, imageUri: null, typeLine: "" });
const view = (over: Partial<TradeView> = {}) => ({
  state: "theirs", confirmed: false, cards: { theirs: [card("Opt"), card("Shock")], yours: [card("Ponder")], previous: null }, ...over,
}) as TradeView;
const row = (state: string, over: Partial<TradeListRow> = {}) => ({
  row: { state, waitsOnYou: true, byYou: false }, confirmed: false, theirs: ["Shock", "Opt"], yours: ["Ponder"], ...over,
}) as TradeListRow;

describe("keptStands", () => {
  it("holds for the same state and cards, in any order", () => {
    expect(keptStands(view(), row("offer"))).toBe(true);
  });
  it("fails once the trade moved: a counter, other cards, a confirm", () => {
    expect(keptStands(view(), row("countered"))).toBe(false);
    expect(keptStands(view(), row("offer", { theirs: ["Opt"] }))).toBe(false);
    expect(keptStands(view({ state: "traded" }), row("traded", { confirmed: true }))).toBe(false);
  });
});

describe("dropTrade", () => {
  beforeEach(() => noteReader("me"));
  afterEach(() => noteReader(null));
  it("drops the trade, its confirm and every friend's spares, and leaves other trades", () => {
    for (const k of [tradeKey("a"), confirmKey("a"), tradeSheetKey("p"), tradeKey("b")]) keepRead(k, 1);
    dropTrade("a");
    expect([tradeKey("a"), confirmKey("a"), tradeSheetKey("p"), tradeKey("b")].map((k) => keptRead(k))).toEqual([undefined, undefined, undefined, 1]);
  });
});
