// The app-wide message for a credit that landed: it asks once the page settles, waits while something stands over the page,
// and redraws the two pages that list what is earned.
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ landed: vi.fn(), refresh: vi.fn(), path: "/decks" }));
vi.mock("../../app/reward-actions", () => ({ landedRewardsAction: m.landed }));
vi.mock("next/navigation", () => ({ usePathname: () => m.path, useRouter: () => ({ refresh: m.refresh, push: vi.fn() }) }));
vi.mock("../../lib/session-token", () => ({ sessionTokenRenewed: async () => {} }));

import { rewardsCopy } from "../../lib/copy/rewards";
import { mayHaveEarned } from "../../lib/rewards/signal";
import { REWARD_ASK_MS, RewardHost } from "./reward-host";

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const NONE = { keys: [], credits: 0, earned: 0, bonus: false };

beforeEach(() => {
  vi.useFakeTimers();
  m.landed.mockReset();
  m.landed.mockResolvedValue(NONE);
  m.refresh.mockReset();
  m.path = "/decks";
});
afterEach(() => vi.useRealTimers());

describe("RewardHost", () => {
  it("asks once the page settles and names what landed", async () => {
    m.landed.mockResolvedValue({ keys: ["scan"], credits: 1, earned: 1, bonus: false });
    render(<RewardHost />);
    await pass(REWARD_ASK_MS - 1);
    expect(m.landed).not.toHaveBeenCalled();
    await pass(1);
    expect(screen.getByText(rewardsCopy.cheer.scan)).toBeTruthy();
    expect(m.refresh).not.toHaveBeenCalled();
  });

  it("asks again after a press that can earn", async () => {
    render(<RewardHost />);
    await pass(REWARD_ASK_MS);
    expect(m.landed).toHaveBeenCalledTimes(1);
    act(() => mayHaveEarned());
    await pass(REWARD_ASK_MS);
    expect(m.landed).toHaveBeenCalledTimes(2);
  });

  it("does not ask while a dialog is open, so no credit is claimed unseen", async () => {
    const dialog = document.body.appendChild(document.createElement("div"));
    dialog.setAttribute("role", "dialog");
    render(<RewardHost />);
    await pass(REWARD_ASK_MS * 3);
    expect(m.landed).not.toHaveBeenCalled();
    dialog.remove();
    await pass(REWARD_ASK_MS);
    expect(m.landed).toHaveBeenCalledTimes(1);
  });

  it("redraws Home when a credit lands there, and any page when the launch bonus does", async () => {
    m.landed.mockResolvedValue({ ...NONE, bonus: true });
    const { unmount } = render(<RewardHost />);
    await pass(REWARD_ASK_MS);
    expect(m.refresh).toHaveBeenCalledTimes(1);
    unmount();
    m.path = "/";
    m.landed.mockResolvedValue({ keys: ["week"], credits: 1, earned: 0, bonus: false });
    render(<RewardHost />);
    await pass(REWARD_ASK_MS);
    expect(m.refresh).toHaveBeenCalledTimes(2);
  });

  it("counts every credit when two weeks' land at once", async () => {
    m.landed.mockResolvedValue({ keys: ["week"], credits: 2, earned: 0, bonus: false });
    render(<RewardHost />);
    await pass(REWARD_ASK_MS);
    expect(screen.getByText(rewardsCopy.landedMany(2))).toBeTruthy();
    expect(screen.getByText("+2")).toBeTruthy();
  });
});
