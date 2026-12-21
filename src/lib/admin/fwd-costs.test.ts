// Today's "Every app cost" tile reads The 99's line out of fwd-costs (admin redesign A3).
import { describe, expect, it, vi } from "vitest";
import { appCostOf, FWD_COSTS_UNREAD_LOG, readAppCost } from "./fwd-costs";

const MONTH = {
  at: "2026-10-12T06:00:00Z",
  fixed: [{ app: "the-99", usd: 20 }, { app: "other", usd: 5 }],
  sources: { vercel: { byApp: { "the-99": 1.5, other: 2 } }, neon: { byApp: { "the-99": 0.25 } }, broken: null },
};
const CONFIG = { budgets: { "the-99": 150 } };

describe("appCostOf", () => {
  it("adds the app's fixed lines and every source's share, with its budget", () => {
    expect(appCostOf(MONTH, CONFIG)).toEqual({ usd: 21.75, budgetUsd: 150, at: MONTH.at });
  });

  it("has no budget without a config, and is null off-shape", () => {
    expect(appCostOf(MONTH, null)?.budgetUsd).toBeNull();
    expect(appCostOf({ fixed: [] }, CONFIG)).toBeNull();
    expect(appCostOf("nope", CONFIG)).toBeNull();
    expect(appCostOf({ ...MONTH, at: "pending" }, CONFIG)).toBeNull();
  });
});

describe("readAppCost", () => {
  const ok = (body: unknown) => ({ ok: true, json: async () => body }) as Response;

  it("reads nothing without a token, and never asks GitHub", async () => {
    const fetch = vi.fn();
    expect(await readAppCost("2026-10", { token: undefined, fetch, log: vi.fn() })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the month and the config with the token in the header only", async () => {
    const fetch = vi.fn(async (url: string) => ok(url.endsWith("config.json") ? CONFIG : MONTH));
    expect(await readAppCost("2026-10", { token: "t0k", fetch: fetch as unknown as typeof globalThis.fetch, log: vi.fn() })).toEqual({ usd: 21.75, budgetUsd: 150, at: MONTH.at });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/data\/2026-10\.json$/);
    expect(url).not.toContain("t0k");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t0k");
  });

  it("logs one fixed line and returns null when the month cannot be read", async () => {
    const log = vi.fn();
    const fetch = vi.fn(async () => ({ ok: false }) as Response);
    expect(await readAppCost("2026-10", { token: "t0k", fetch: fetch as unknown as typeof globalThis.fetch, log })).toBeNull();
    expect(log).toHaveBeenCalledWith(FWD_COSTS_UNREAD_LOG);
  });
});
