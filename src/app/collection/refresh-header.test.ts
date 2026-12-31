import { beforeEach, describe, expect, it, vi } from "vitest";

const worth = vi.hoisted(() => vi.fn());
const captured = vi.hoisted(() => vi.fn());
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../../lib/home/summary", () => ({
  getCollectionStats: async () => ({ totalCards: 5, uniqueCards: 4 }),
  getCollectionLastUpdated: async () => null,
}));
vi.mock("../../lib/collection/held-token-copies", () => ({ getHeldTokenCopies: async () => 7 }));
vi.mock("../../lib/collection/history", async (actual) => ({
  ...(await actual<typeof import("../../lib/collection/history")>()),
  collectionHasHistory: async () => true,
}));
vi.mock("../../lib/stores/preference", () => ({ readerStoreForPage: async () => "manapool" }));
vi.mock("../../lib/collection/value-live", () => ({ liveCollectionValue: worth }));
vi.mock("../../lib/sentry/capture", () => ({ captureServerError: captured }));

const { refreshCollectionHeader } = await import("./actions");

beforeEach(() => {
  worth.mockReset();
  captured.mockReset();
});

// The head replaces every figure it holds with this answer, so one left out disappears from the page.
describe("refreshCollectionHeader", () => {
  it("answers the worth beside the counts", async () => {
    worth.mockResolvedValue(325_000);
    expect(await refreshCollectionHeader()).toEqual({
      stats: { totalCards: 5, uniqueCards: 4, tokens: 7, worthCents: 325_000 },
      lastUpdatedLabel: null,
      historyHasEntries: true,
    });
  });

  it("still answers the counts when the worth cannot be read", async () => {
    const failed = new Error("no prices");
    worth.mockRejectedValue(failed);
    expect((await refreshCollectionHeader()).stats).toEqual({ totalCards: 5, uniqueCards: 4, tokens: 7, worthCents: null });
    expect(captured).toHaveBeenCalledWith("collection.worth", failed);
  });
});
