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

  it("reads a held copy as free when every deck holding it is one the player selected to take cards from", () => {
    const held = (claims: { id: string; name: string; mature: boolean }[], free = 0) => ({ owned: 1, free, claims }) as unknown as Parameters<typeof poolOwnership>[0];
    const elves = [{ id: "d-elves", name: "Elves", mature: true }];
    expect(poolOwnership(held(elves), false, new Set(["d-elves"]))).toEqual({ spare: true, held: false });
    expect(poolOwnership(held(elves, -1), true, new Set(["d-elves"]))).toEqual({ spare: true, held: false });
    // Also held by a deck the player did not select: still a second copy.
    expect(poolOwnership(held([...elves, { id: "d-gob", name: "Goblins", mature: true }]), false, new Set(["d-elves"]))).toEqual({ spare: false, held: true });
    expect(poolOwnership(held(elves), false)).toEqual({ spare: false, held: true });
    // A commander or a locked card can never be pulled.
    expect(poolOwnership(held([{ ...elves[0], commander: true } as never]), false, new Set(["d-elves"]))).toEqual({ spare: false, held: true });
    expect(poolOwnership(held([{ ...elves[0], locked: true } as never]), false, new Set(["d-elves"]))).toEqual({ spare: false, held: true });
  });
});

