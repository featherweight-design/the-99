import { describe, expect, it } from "vitest";
import { tradeCopy } from "./trades";

const t = tradeCopy.confirm;

describe("trade confirm copy", () => {
  it("names only the parts of the receipt that moved", () => {
    expect(t.saved(2, 1)).toBe("Saved. 2 added, 1 removed.");
    expect(t.saved(2, 0)).toBe("Saved. 2 added.");
    expect(t.saved(0, 1)).toBe("Saved. 1 removed.");
    expect(t.saved(0, 0)).toBe("Saved. Nothing to change.");
  });

  it("names one skipped card and counts several", () => {
    expect(t.skipped(["Sol Ring"])).toBe("Sol Ring skipped: it’s not in your collection.");
    expect(t.skipped(["Sol Ring", "Arcane Signet"])).toBe("2 cards skipped: they’re not in your collection.");
  });

  it("counts the cards in a group", () => {
    expect(t.count(1)).toBe("1 card");
    expect(t.count(3)).toBe("3 cards");
  });

  it("draws the mono line under a name", () => {
    expect(t.printing("Commander Legends", "12", t.finish.foil)).toBe("Commander Legends · #12 · Foil");
  });
});
