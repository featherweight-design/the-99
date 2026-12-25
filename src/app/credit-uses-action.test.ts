// getCreditUses: the standing line's figures only for a spent reader (the credit line's own rule), and the deck list only
// for a reader with cards.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireUserId: vi.fn(),
  requestFlags: vi.fn(),
  getCollectionStats: vi.fn(),
  listDecksWithStats: vi.fn(),
  readAllowance: vi.fn(),
  readFreeAllowance: vi.fn(),
  readWelcomeState: vi.fn(),
  welcomeSheetFor: vi.fn(),
}));
vi.mock("../lib/auth", () => ({ requireUserId: m.requireUserId }));
vi.mock("../lib/flags/request", () => ({ requestFlags: m.requestFlags }));
vi.mock("../lib/home/summary", () => ({ getCollectionStats: m.getCollectionStats }));
vi.mock("../lib/decks/read", () => ({ listDecksWithStats: m.listDecksWithStats }));
vi.mock("../lib/model/allowance", () => ({ readAllowance: m.readAllowance }));
vi.mock("../lib/payments/welcome-read", () => ({
  readFreeAllowance: m.readFreeAllowance,
  readWelcomeState: m.readWelcomeState,
  welcomeSheetFor: m.welcomeSheetFor,
}));

import { getCreditUses } from "./credit-uses-action";

const NEXT = new Date("2026-12-05T09:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  m.requireUserId.mockResolvedValue("user_1");
  m.requestFlags.mockResolvedValue({});
  m.readFreeAllowance.mockResolvedValue({ limit: 1, windowMs: 86_400_000 });
  m.readWelcomeState.mockResolvedValue({ kind: "none" });
  m.welcomeSheetFor.mockReturnValue(null);
  m.listDecksWithStats.mockResolvedValue([]);
  m.getCollectionStats.mockResolvedValue({ uniqueCards: 10 });
});

describe("getCreditUses", () => {
  it("draws no standing line while a credit remains", async () => {
    m.readAllowance.mockResolvedValue({ used: 0, limit: 1, reopensAt: null, nextAt: NEXT });
    expect((await getCreditUses()).standing).toBeNull();
  });

  it("carries the standing figures once the credits are gone", async () => {
    m.readAllowance.mockResolvedValue({ used: 1, limit: 1, reopensAt: NEXT, nextAt: NEXT });
    expect((await getCreditUses()).standing).toEqual({ total: 1, nextAtMs: NEXT.getTime() });
  });

  it("reads no deck list for a reader without cards", async () => {
    m.getCollectionStats.mockResolvedValue({ uniqueCards: 0 });
    m.readAllowance.mockResolvedValue({ used: 0, limit: 1, reopensAt: null, nextAt: null });
    await getCreditUses();
    expect(m.listDecksWithStats).not.toHaveBeenCalled();
    expect(m.welcomeSheetFor).toHaveBeenCalledWith({}, { cards: 0, decks: [] });
  });

  it("reads the deck list for a reader with cards", async () => {
    m.readAllowance.mockResolvedValue({ used: 0, limit: 1, reopensAt: null, nextAt: null });
    await getCreditUses();
    expect(m.listDecksWithStats).toHaveBeenCalledWith("user_1", "name");
  });
});
