import { describe, expect, it, vi } from "vitest";

vi.mock("../../../db", () => ({ db: {} }));

import { poolOwnership } from "./pool-load";

const a = (owned: number, free: number) => ({ owned, free }) as Parameters<typeof poolOwnership>[0];

describe("poolOwnership", () => {
  it("reads a card the deck holds as covered at free 0, and held only when short", () => {
    expect(poolOwnership(a(1, 0), true)).toEqual({ spare: true, held: false });
    expect(poolOwnership(a(1, -1), true)).toEqual({ spare: false, held: true });
    expect(poolOwnership(a(0, -1), true)).toEqual({ spare: false, held: false });
  });

  it("reads a card outside the deck as spare only with a copy free", () => {
    expect(poolOwnership(a(1, 0), false)).toEqual({ spare: false, held: true });
    expect(poolOwnership(a(2, 1), false)).toEqual({ spare: true, held: false });
    expect(poolOwnership(undefined, false)).toEqual({ spare: false, held: false });
  });
});
