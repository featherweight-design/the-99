import { describe, expect, it } from "vitest";
import type { Availability } from "../cards/availability";
import { availabilityState } from "../cards/availability";
import { newCardsLine } from "./line";
import { DEFAULT_RANGE, newCardsHref, NEW_CARDS_PATH, parseRange } from "./range";
import { newCardsEnabled } from "./flag";

const free = { owned: 1, claims: [] } as unknown as Availability;

describe("newCardsLine", () => {
  it("counts the free cards and keeps the newest arrival among them", () => {
    expect(availabilityState(free)).toBe("free");
    const availability = new Map([["a", free], ["b", free]]);
    expect(newCardsLine([{ id: "a", at: 5 }, { id: "b", at: 9 }, { id: "taken", at: 20 }], availability)).toEqual({ cards: 2, newest: 9 });
  });

  it("is no line at all with nothing free", () => {
    expect(newCardsLine([{ id: "a", at: 5 }], new Map())).toBeNull();
  });
});

describe("the range in the address", () => {
  it("falls back to the default, whose address is bare", () => {
    expect(parseRange("7")).toBe("7");
    expect([parseRange("8"), parseRange(undefined), parseRange(null)]).toEqual([DEFAULT_RANGE, DEFAULT_RANGE, DEFAULT_RANGE]);
    expect(newCardsHref(DEFAULT_RANGE)).toBe(NEW_CARDS_PATH);
    expect(newCardsHref("last")).toBe(`${NEW_CARDS_PATH}?added=last`);
  });
});

describe("newCardsEnabled", () => {
  it("is on for exactly 'true'", () => {
    const on = (v?: string) => newCardsEnabled({ NEW_CARDS_ENABLED: v } as unknown as NodeJS.ProcessEnv);
    expect([on("true"), on("1"), on(undefined)]).toEqual([true, false, false]);
  });
});
