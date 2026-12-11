import { beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({ held: vi.fn() }));
vi.mock("../../db", () => ({ db: {} }));
vi.mock("../tokens/hand", () => ({ heldTokenTotals: stub.held }));

import { withOwnedTokens } from "./owned";
import type { Guess } from "./match";

const T1 = "33333333-3333-4333-8333-333333333333";
const T2 = "55555555-5555-4555-8555-555555555555";
const guess = (oracleId: string, kind: "card" | "token"): Guess => ({
  oracleId, name: "x", scryfallId: "s", typeLine: "t", imageUri: null, score: 0.5, printings: [], kind,
});

beforeEach(() => stub.held.mockReset());

describe("withOwnedTokens", () => {
  it("reads the reader's own held tokens and sets owned on each token guess, 0 when not held", async () => {
    stub.held.mockResolvedValue([{ tokenOracleId: T1, total: 4, updatedAt: new Date() }]);
    const out = await withOwnedTokens("user_1", [guess(T1, "token"), guess(T2, "token")]);
    expect(stub.held).toHaveBeenCalledWith(expect.anything(), "user_1");
    expect(out.map((g) => g.owned)).toEqual([4, 0]);
  });

  it("leaves a card guess without owned, and reads nothing when no guess is a token", async () => {
    const cards = [guess("11111111-1111-4111-8111-111111111111", "card")];
    expect(await withOwnedTokens("user_1", cards)).toBe(cards);
    expect(stub.held).not.toHaveBeenCalled();
    stub.held.mockResolvedValue([]);
    const mixed = await withOwnedTokens("user_1", [guess(T1, "token"), cards[0]]);
    expect(mixed[1]).not.toHaveProperty("owned");
  });
});
