import { describe, expect, it } from "vitest";
import { CARD_CAP_CENTS } from "../precons/upgrade/constants";
import { HELD_COPY_CEILING_CENTS, heldCopyOffered, isHeldCopy, isSpareCopy } from "./held-copy";

describe("isHeldCopy (H1)", () => {
  it("is an owned card with no free copy", () => {
    expect(isHeldCopy({ owned: 1, free: 0 })).toBe(true);
    expect(isHeldCopy({ owned: 2, free: -1 })).toBe(true);
  });
  it("is not a spare copy, an unowned card or a card with no claim row", () => {
    expect(isHeldCopy({ owned: 2, free: 1 })).toBe(false);
    expect(isHeldCopy({ owned: 0, free: 0 })).toBe(false);
    expect(isHeldCopy(undefined)).toBe(false);
  });
});

describe("heldCopyOffered (H2)", () => {
  it("is the guided build's $12 per-card cap", () => {
    expect(HELD_COPY_CEILING_CENTS).toBe(CARD_CAP_CENTS);
    expect(HELD_COPY_CEILING_CENTS).toBe(1200);
  });
  it("offers at or under the ceiling, never over it or unpriced", () => {
    expect(heldCopyOffered(150)).toBe(true);
    expect(heldCopyOffered(1200)).toBe(true);
    expect(heldCopyOffered(1201)).toBe(false);
    expect(heldCopyOffered(null)).toBe(false);
    expect(heldCopyOffered(undefined)).toBe(false);
  });
});

describe("isSpareCopy (H7)", () => {
  it("is an owned card with a free copy, and nothing else", () => {
    expect(isSpareCopy({ owned: 1, free: 1 })).toBe(true);
    expect(isSpareCopy({ owned: 1, free: 0 })).toBe(false);
    expect(isSpareCopy({ owned: 0, free: 1 })).toBe(false);
    expect(isSpareCopy(undefined)).toBe(false);
  });
});
