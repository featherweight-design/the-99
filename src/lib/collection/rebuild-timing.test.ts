import { afterEach, describe, expect, it, vi } from "vitest";

const warn = vi.fn();
vi.mock("../sentry/capture", () => ({ captureServerWarning: (...args: unknown[]) => warn(...args) }));

const { logRebuild, poolSnapshot, timePhase, SLOW_REBUILD_MS } = await import("./rebuild-timing");

afterEach(() => {
  warn.mockReset();
  delete (globalThis as { __the99Pool?: unknown }).__the99Pool;
  vi.restoreAllMocks();
});

describe("timePhase", () => {
  it("records the phase under its label and hands back the result", async () => {
    const phases: Record<string, number> = {};
    expect(await timePhase(phases, "rows", async () => 7)).toBe(7);
    expect(Object.keys(phases)).toEqual(["rows"]);
  });

  it("times nothing when no recorder is given, and still records a phase that threw", async () => {
    expect(await timePhase(undefined, "rows", async () => 1)).toBe(1);
    const phases: Record<string, number> = {};
    await expect(timePhase(phases, "rows", async () => { throw new Error("db down"); })).rejects.toThrow("db down");
    expect(Object.keys(phases)).toEqual(["rows"]);
  });
});

describe("poolSnapshot", () => {
  it("reads open, idle and waiting counts off the shared pool", () => {
    expect(poolSnapshot()).toBe("none");
    (globalThis as { __the99Pool?: unknown }).__the99Pool = { totalCount: 3, idleCount: 1, waitingCount: 2 };
    expect(poolSnapshot()).toBe("3/1/2");
  });
});

describe("logRebuild", () => {
  it("logs source, pool start and end, and each phase, and stays quiet for Sentry when fast", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    (globalThis as { __the99Pool?: unknown }).__the99Pool = { totalCount: 2, idleCount: 2, waitingCount: 0 };
    logRebuild(900, "warm", { rows: 400, prices: 300 }, "1/1/0");
    expect(log).toHaveBeenCalledWith("[collection] list rebuilt 900ms source=warm pool=1/1/0>2/2/0 rows=400 prices=300");
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns Sentry past the threshold with the same fields, as strings, and no id", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    logRebuild(SLOW_REBUILD_MS + 1, "visit", { rows: 12_000 }, "5/0/4");
    expect(warn).toHaveBeenCalledTimes(1);
    const [tag, , tags] = warn.mock.calls[0];
    expect(tag).toBe("collection-rebuild-slow");
    expect(tags).toEqual({ ms: String(SLOW_REBUILD_MS + 1), source: "visit", pool: "5/0/4>none", phase_rows: "12000" });
  });
});
