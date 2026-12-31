import { describe, expect, it } from "vitest";
import { newCardsCopy } from "./new-cards";

describe("newCardsCopy.result", () => {
  it("agrees with how many stand out, not with how many are new", () => {
    expect(newCardsCopy.result(1, 1)).toBe("1 of 1 card stands out for a deck");
    expect(newCardsCopy.result(1, 63)).toBe("1 of 63 cards stands out for a deck");
    expect(newCardsCopy.result(25, 63)).toBe("25 of 63 cards stand out for a deck");
  });
});
