import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hide = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../app/reward-actions", () => ({ hideRewardsAction: hide }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { rewardsCopy as c } from "../../lib/copy/rewards";
import { SCAN_HREF } from "../../lib/collection/scan-link";
import { FEEDBACK_HREF } from "../../lib/feedback/ask-link";
import { DISCOVERIES } from "../../lib/rewards/rule";
import { HomeRewards, resetRewardsHidden } from "./home-rewards";

const STATE = { done: ["friend"] as const, toolsTried: 1, weekDone: false };
beforeEach(() => {
  resetRewardsHidden();
  hide.mockReset();
  hide.mockResolvedValue(undefined);
});

describe("HomeRewards", () => {
  it("links each row not done to where it is done", () => {
    render(<HomeRewards state={STATE} />);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toContain(SCAN_HREF);
    expect(hrefs).toContain(FEEDBACK_HREF);
  });

  it("goes at the press, stays gone on the way back, and returns if the write fails", async () => {
    const first = render(<HomeRewards state={STATE} />);
    fireEvent.click(screen.getByRole("button", { name: c.hideAria }));
    expect(screen.queryByText(c.head)).toBeNull();
    expect(hide).toHaveBeenCalledTimes(1);
    first.unmount();
    const second = render(<HomeRewards state={STATE} />);
    expect(screen.queryByText(c.head)).toBeNull();
    second.unmount();
    resetRewardsHidden();
    hide.mockRejectedValue(new Error("down"));
    const third = render(<HomeRewards state={STATE} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: c.hideAria })); });
    third.unmount();
    render(<HomeRewards state={STATE} />);
    expect(screen.getByText(c.head)).toBeTruthy();
  });

  it("is gone once all six are earned", () => {
    render(<HomeRewards state={{ done: [...DISCOVERIES], toolsTried: 3, weekDone: false }} />);
    expect(screen.queryByText(c.head)).toBeNull();
  });
});
