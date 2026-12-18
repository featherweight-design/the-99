import { describe, expect, it } from "vitest";
import { dealHand, drawCard, handCopies, HAND_SIZE, putOnBottom, shuffled, togglePick } from "./sample-hand-deal";

const card = (id: string, quantity = 1) => ({ oracleId: id, quantity });
const deck = (n: number) => handCopies(Array.from({ length: n }, (_, i) => card(`c${i}`)));
/** A fixed sequence so a shuffle is repeatable. */
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]!; };

describe("handCopies", () => {
  it("draws each copy apart, so two of a basic are two cards", () => {
    expect(handCopies([card("forest", 2), card("sol")]).map((c) => c.key)).toEqual(["forest-0", "forest-1", "sol-0"]);
  });
});

describe("shuffled", () => {
  it("keeps every card exactly once", () => {
    const out = shuffled([1, 2, 3, 4, 5], seq(0.9, 0.1, 0.5, 0.3));
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("dealHand", () => {
  it("deals 7 and leaves the rest as the library", () => {
    const d = dealHand(deck(99))!;
    expect(d.hand).toHaveLength(HAND_SIZE);
    expect(d.library).toHaveLength(92);
    expect(new Set([...d.hand, ...d.library].map((c) => c.key)).size).toBe(99);
  });

  it("is null under 7 cards", () => {
    expect(dealHand(deck(6))).toBeNull();
  });

  it("puts nothing on the bottom for the free mulligan, then one more per mulligan", () => {
    expect(dealHand(deck(20), 0)!.toBottom).toBe(0);
    expect(dealHand(deck(20), 1)!.toBottom).toBe(0);
    expect(dealHand(deck(20), 2)!.toBottom).toBe(1);
    expect(dealHand(deck(20), 4)!.toBottom).toBe(3);
  });
});

describe("choosing the bottom", () => {
  const twoDown = () => dealHand(deck(20), 3)!; // toBottom 2

  it("marks and unmarks a card", () => {
    const s = twoDown();
    const k = s.hand[0]!.key;
    expect(togglePick(s, k).picked).toEqual([k]);
    expect(togglePick(togglePick(s, k), k).picked).toEqual([]);
  });

  it("lets the oldest mark give way past the count", () => {
    const s = twoDown();
    const [a, b, c] = s.hand.map((x) => x.key);
    expect(togglePick(togglePick(togglePick(s, a!), b!), c!).picked).toEqual([b, c]);
  });

  it("ignores a mark when nothing is owed", () => {
    const s = dealHand(deck(20), 1)!;
    expect(togglePick(s, s.hand[0]!.key)).toBe(s);
  });

  it("moves the marked cards under the library only once the count is met", () => {
    const s = twoDown();
    const [a, b] = s.hand.map((x) => x.key);
    expect(putOnBottom(togglePick(s, a!))).toEqual(togglePick(s, a!));
    const done = putOnBottom(togglePick(togglePick(s, a!), b!));
    expect(done.hand.map((c) => c.key)).not.toContain(a);
    expect(done.hand).toHaveLength(5);
    expect(done.library.slice(-2).map((c) => c.key)).toEqual([a, b]);
    expect(done.toBottom).toBe(0);
  });
});

describe("drawCard", () => {
  it("takes the top card into draws", () => {
    const s = dealHand(deck(9))!;
    const top = s.library[0]!;
    const next = drawCard(s);
    expect(next.draws).toEqual([top]);
    expect(next.library).toHaveLength(1);
  });

  it("is a no-op on an empty library", () => {
    const s = drawCard(drawCard(dealHand(deck(9))!));
    expect(s.library).toHaveLength(0);
    expect(drawCard(s)).toBe(s);
  });
});
