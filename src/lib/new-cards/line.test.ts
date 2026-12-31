import { describe, expect, it } from "vitest";
import type { Availability } from "../cards/availability";
import { availabilityState } from "../cards/availability";
import { newCardsLine } from "./line";
import { DEFAULT_RANGE, newCardsHref, NEW_CARDS_PATH, parseRange } from "./range";
import { newCardsEnabled } from "./flag";

const free = { owned: 1, claims: [] } as unknown as Availability;
const NOW = Date.UTC(2027, 1, 10);
const ago = (days: number) => NOW - days * 86_400_000;

describe("newCardsLine", () => {
  it("counts the free cards and keeps the newest arrival among them", () => {
    expect(availabilityState(free)).toBe("free");
    const availability = new Map([["a", free], ["b", free]]);
    const arrivals = [{ id: "a", at: ago(5) }, { id: "b", at: ago(3) }, { id: "gone", at: ago(1) }, { id: "a", at: ago(60) }];
    expect(newCardsLine(arrivals, availability, NOW)).toEqual({ cards: 2, newest: ago(3), range: "30" });
  });

  it("reaches back 90 days when nothing newer is free", () => {
    expect(newCardsLine([{ id: "a", at: ago(45) }], new Map([["a", free]]), NOW)).toEqual({ cards: 1, newest: ago(45), range: "90" });
  });

  it("is no line at all with nothing free", () => {
    expect(newCardsLine([{ id: "a", at: ago(5) }], new Map(), NOW)).toBeNull();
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
