import { describe, expect, it } from "vitest";
import { canonicalTag, normalizeTag, TAG_MAX } from "./card-tag-rules";

describe("normalizeTag", () => {
  it("trims, collapses whitespace and drops control characters", () => {
    expect(normalizeTag("  Big   mana\t")).toBe("Big mana");
    expect(normalizeTag("Wi\u0007ncons")).toBe("Wincons");
    expect(normalizeTag("Big\tmana")).toBe("Big mana");
    expect(normalizeTag("Big\nmana")).toBe("Big mana");
  });
  it("refuses empty, non-string and over-long words", () => {
    expect(normalizeTag("   ")).toBeNull();
    expect(normalizeTag(42)).toBeNull();
    expect(normalizeTag("x".repeat(TAG_MAX))).toBe("x".repeat(TAG_MAX));
    expect(normalizeTag("x".repeat(TAG_MAX + 1))).toBeNull();
  });
  it("counts characters, not UTF-16 units", () => {
    expect(normalizeTag("🔥".repeat(TAG_MAX))).toBe("🔥".repeat(TAG_MAX));
  });
});

describe("canonicalTag", () => {
  it("takes this deck's spelling first, then another deck's, else the words as typed", () => {
    expect(canonicalTag("stax", ["Stax"], ["STAX"])).toBe("Stax");
    expect(canonicalTag("ramp", ["Stax"], ["Ramp"])).toBe("Ramp");
    expect(canonicalTag("Big mana", ["Stax"], ["Ramp"])).toBe("Big mana");
  });
});
