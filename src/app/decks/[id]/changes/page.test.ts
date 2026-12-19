// The deck changes page counts its `still short` cards over the draft's incoming rows.
import { describe, expect, it, vi } from "vitest";

const DECK = "22222222-2222-4222-8222-222222222222";
const stub = vi.hoisted(() => ({
  count: vi.fn(async () => 0),
  admits: vi.fn((a: { changes: number }) => (void a, true)),
  version: { id: "v1" } as { id: string } | null,
  rows: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
  redirect: () => { throw new Error("redirect"); },
}));
vi.mock("../../../../lib/auth", () => ({ requireUserId: async () => "user_1" }));
vi.mock("../../../../lib/flags/request", () => ({ requestFlags: async () => ({}) }));
vi.mock("../../../../lib/decks/read", () => ({
  getDeckReviewHeader: async () => ({ built: 99, hasPartner: false, unresolvedCount: 0 }),
  loadSourceDeckFigures: async () => new Map(),
}));
vi.mock("../../../../lib/decks/draft-state", () => ({
  changeCount: () => 1,
  loadDraftRows: async (...args: unknown[]) => {
    stub.rows(...args);
    return {
      state: { version: stub.version },
      rows: stub.version
        ? { in: [{ oracleId: "o1", proxied: false, bucket: "missing", availability: null }], out: [] }
        : { in: [], out: [] },
    };
  },
  loadDraftShape: async () => [],
  loadVersionShape: async () => [],
}));
vi.mock("../../../../lib/zone/server", () => ({ resolveZone: async () => null }));
vi.mock("./admits-review", () => ({ admitsReview: stub.admits }));
vi.mock("../../../../lib/collection/summary-read", () => ({ countContestedCards: stub.count }));

const { default: ChangesPage } = await import("./page");

describe("the deck changes page", () => {
  it("counts contested cards over the incoming rows", async () => {
    // Only the count is under test: whatever the rest of the render does with these stubs is not.
    await ChangesPage({ params: Promise.resolve({ id: DECK }), searchParams: Promise.resolve({}) } as never).catch(() => null);
    expect(stub.count).toHaveBeenCalledTimes(1);
    expect(stub.count.mock.calls[0] as unknown[]).toEqual([["o1"], "user_1"]);
  });

  // Review R1 (2026-12-19): a brew is priced only when the visit IS the v1 commit, and its
  // priced adds (v1's whole list) never count as changes that admit the page.
  it("prices a brew only on the commit arrival, and admits it by readiness alone", async () => {
    stub.version = null;
    const visit = (searchParams: Record<string, string>) =>
      ChangesPage({ params: Promise.resolve({ id: DECK }), searchParams: Promise.resolve(searchParams) } as never)
        .catch(() => null);

    stub.rows.mockClear();
    stub.admits.mockClear();
    await visit({ commit: "1" });
    expect(stub.rows.mock.calls[0]?.[3]).toEqual({ priceBrew: true });
    expect(stub.admits.mock.calls[0]?.[0]).toMatchObject({ changes: 0, hasVersion: false });

    stub.rows.mockClear();
    await visit({});
    expect(stub.rows.mock.calls[0]?.[3]).toEqual({ priceBrew: false });
    stub.version = { id: "v1" };
  });
});
