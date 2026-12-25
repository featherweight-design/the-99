import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ env: {} as Record<string, string>, grant: vi.fn(), bonus: vi.fn(), claim: vi.fn(), hide: vi.fn() }));
vi.mock("../lib/auth", () => ({ requireUserId: async () => "user_a" }));
vi.mock("../lib/flags/request", () => ({ requestFlags: async () => m.env }));
vi.mock("../lib/rewards/grant", () => ({ grantRewards: m.grant, grantLaunchBonus: m.bonus }));
vi.mock("../lib/rewards/read", () => ({ claimLanded: m.claim, hideRewardsWrite: m.hide }));

const { hideRewardsAction, landedRewardsAction } = await import("./reward-actions");

beforeEach(() => {
  m.env = { REWARD_CREDITS_ENABLED: "true" };
  for (const f of [m.grant, m.bonus, m.claim, m.hide]) f.mockReset();
  m.bonus.mockResolvedValue(false);
  m.claim.mockResolvedValue({ keys: ["earned:scan:user_a", "earned:week-2026-12-21:user_a"], earned: 1 });
});

describe("landedRewardsAction", () => {
  it("grants what is owed first, then names what has not been told", async () => {
    expect(await landedRewardsAction()).toEqual({ keys: ["scan", "week"], credits: 2, earned: 1, bonus: false });
    expect(m.grant.mock.invocationCallOrder[0]).toBeLessThan(m.claim.mock.invocationCallOrder[0]!);
  });

  it("says when the launch bonus landed", async () => {
    m.bonus.mockResolvedValue(true);
    expect((await landedRewardsAction()).bonus).toBe(true);
  });

  it("grants and claims nothing while the switch is off, and hides nothing", async () => {
    m.env = {};
    expect(await landedRewardsAction()).toEqual({ keys: [], credits: 0, earned: 0, bonus: false });
    await hideRewardsAction();
    for (const f of [m.grant, m.bonus, m.claim, m.hide]) expect(f).not.toHaveBeenCalled();
  });

  it("hides the list for the account", async () => {
    await hideRewardsAction();
    expect(m.hide).toHaveBeenCalledWith("user_a");
  });
});
