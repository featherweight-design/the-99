import { describe, expect, it } from "vitest";
import { dollars, suggested, typedCents } from "./price-view";

describe("an alert's figures", () => {
  it("starts a tenth under today's price, or at the store's own while it has none", () => {
    expect(suggested(7938)).toBe("71");
    expect(suggested(90)).toBe("1");
    expect(suggested(null, 4999)).toBe("50");
    expect(suggested(null)).toBe("");
  });
  it("reads dollars and cents, and nothing else, as a price", () => {
    expect([" 70 ", "69.5", "69.50", "$70", "70.", "1,200"].map(typedCents)).toEqual([7000, 6950, 6950, 7000, 7000, 120000]);
    expect(["", "0", "-4", "7,0", "69,50", "1e3", "70.123", "1234567"].map(typedCents)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it("draws cents only when there are some", () => {
    expect([dollars(7000), dollars(6950)]).toEqual(["$70", "$69.50"]);
  });
});
