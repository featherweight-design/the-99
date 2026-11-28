// The copies a trade can still take (accepted asks leave the trade): `addableCopies`.
import { describe, expect, it } from "vitest";
import { addableCopies } from "./spare-rules";

describe("addableCopies", () => {
  it("is the spares less the copies a Yes already committed", () => {
    expect(addableCopies({ spare: 3, committed: 1 })).toBe(2);
  });

  it("is zero when every spare is committed, and never below it", () => {
    expect(addableCopies({ spare: 1, committed: 1 })).toBe(0);
    expect(addableCopies({ spare: 1, committed: 2 })).toBe(0);
  });

  it("is every spare when nothing is committed", () => {
    expect(addableCopies({ spare: 2, committed: 0 })).toBe(2);
  });
});
