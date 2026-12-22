import { describe, expect, it } from "vitest";
import { CREEP_MAX, creep } from "./creep";

describe("creep (loading bars never fill)", () => {
  it("starts empty, grows, is about 70% at the usual time and never reaches full", () => {
    expect(creep(0, 1000)).toBe(0);
    expect(creep(500, 1000)).toBeGreaterThan(0.4);
    expect(creep(1000, 1000)).toBeCloseTo(0.7, 1);
    expect(creep(60_000, 1000)).toBeLessThanOrEqual(CREEP_MAX);
    expect(creep(2000, 1000)).toBeGreaterThan(creep(1000, 1000));
  });
});
