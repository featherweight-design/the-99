import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ runs: [] as (() => Promise<void>)[], grant: vi.fn(), mark: vi.fn(), people: vi.fn(), table: vi.fn(), report: vi.fn() }));
vi.mock("next/server", () => ({ after: (fn: () => Promise<void>) => h.runs.push(fn) }));
vi.mock("../sentry/survived", () => ({ reportSurvived: h.report }));
vi.mock("../social/reward-facts", () => ({ tradePeople: h.people, tablePeople: h.table }));
vi.mock("./grant", () => ({ grantRewards: h.grant, markCardScannedWrite: h.mark }));

import { checkRewardsLater, checkTableRewardsLater, checkTradeRewardsLater, noteScanLater } from "./later";

const run = async () => { for (const r of h.runs) await r(); };
beforeEach(() => { vi.resetAllMocks(); h.runs = []; });

describe("the reward check behind a press", () => {
  it("runs after the response, never inside the press", async () => {
    checkRewardsLater("user_a");
    expect(h.grant).not.toHaveBeenCalled();
    await run();
    expect(h.grant.mock.calls).toEqual([["user_a"]]);
  });

  it("reports a check that fails and never throws", async () => {
    h.grant.mockRejectedValue(new Error("down"));
    checkRewardsLater("user_a");
    await run();
    expect(h.report).toHaveBeenCalledWith("rewards.grant", expect.any(Error));
  });

  it("checks both people on a confirmed trade", async () => {
    h.people.mockResolvedValue(["user_a", "user_b"]);
    checkTradeRewardsLater("user_a", "t1");
    await run();
    expect(h.grant.mock.calls).toEqual([["user_a"], ["user_b"]]);
  });

  it("checks everyone seated once a table's game is saved", async () => {
    h.table.mockResolvedValue(["user_a", "user_b", "user_c"]);
    checkTableRewardsLater("user_a", "t1");
    await run();
    expect(h.table).toHaveBeenCalledWith("user_a", "t1");
    expect(h.grant.mock.calls).toEqual([["user_a"], ["user_b"], ["user_c"]]);
  });

  it("remembers a scan before it checks", async () => {
    noteScanLater("user_a");
    await run();
    expect(h.mark).toHaveBeenCalledWith("user_a");
    expect(h.mark.mock.invocationCallOrder[0]).toBeLessThan(h.grant.mock.invocationCallOrder[0]);
  });
});
