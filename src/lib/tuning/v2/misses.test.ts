import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ counts: [] as number[], fail: false, wheres: [] as unknown[], warn: vi.fn(), survived: vi.fn() }));
vi.mock("../../../db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: (w: unknown) => {
          h.wheres.push(w);
          return { limit: async () => { if (h.fail) throw new Error("down"); return [{ runs: h.counts.shift() ?? 0 }]; } };
        },
      }),
    }),
  },
}));
vi.mock("../../sentry/capture", () => ({ captureServerWarning: h.warn }));
vi.mock("../../sentry/survived", () => ({ reportSurvived: h.survived }));

const { ALERT_MISSES, FREE_MISSES, missCosts, noteMiss, readMissWarning } = await import("./misses");
const NOW = new Date("2026-12-26T12:00:00Z");

beforeEach(() => {
  h.counts = [];
  h.fail = false;
  h.warn.mockClear();
  h.survived.mockClear();
});

describe("missCosts", () => {
  it("gives the first three of a day back whole, then keeps a credit", () => {
    expect([0, 1, 2, 3].map(missCosts)).toEqual([false, false, false, true]);
    expect(FREE_MISSES).toBeLessThan(ALERT_MISSES);
  });
});

describe("readMissWarning", () => {
  it("says nothing until the next miss would keep a credit, then counts both kinds", async () => {
    h.counts = [2, 0];
    expect(await readMissWarning("user_1", NOW)).toBeNull();
    h.counts = [3, 2];
    expect(await readMissWarning("user_1", NOW)).toBe(5);
  });
});

describe("noteMiss", () => {
  it("says nothing under five in a day", async () => {
    h.counts = [3, 1];
    await noteMiss("user_1", NOW);
    expect(h.warn).not.toHaveBeenCalled();
  });

  it("tells the owner at five, counting those given back and those that kept a credit, and never who", async () => {
    h.counts = [3, 2];
    await noteMiss("user_1", NOW);
    expect(h.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(h.warn.mock.calls)).not.toContain("user_1");
  });

  it("never throws after a run has settled", async () => {
    h.fail = true;
    await expect(noteMiss("user_1", NOW)).resolves.toBeUndefined();
    expect(h.survived).toHaveBeenCalled();
  });
});
