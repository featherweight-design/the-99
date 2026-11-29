import { beforeEach, describe, expect, it, vi } from "vitest";

const spendPageTour = vi.fn(async () => true);
vi.mock("../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../lib/discovery/page-tours", async (original) => ({
  ...(await original<typeof import("../lib/discovery/page-tours")>()),
  spendPageTour: (...a: unknown[]) => spendPageTour(...(a as [])),
}));

const { spendPageTourAction } = await import("./page-tour-actions");

beforeEach(() => {
  spendPageTour.mockClear();
});

describe("spendPageTourAction", () => {
  it("spends the reader's tour with the stops it showed, and reports the claim", async () => {
    expect(await spendPageTourAction("friendPage", ["friendDecks"])).toEqual({ claimed: true });
    expect(spendPageTour).toHaveBeenCalledWith("user_1", "friendPage", ["friendDecks"]);
  });

  it("refuses a key that is not a tour or a catch-up", async () => {
    await expect(spendPageTourAction("home" as never)).rejects.toThrow();
    expect(spendPageTour).not.toHaveBeenCalled();
  });
});
