import { describe, expect, it } from "vitest";
import { sortRoleCards } from "./coverage-sort";
import type { RoleCard } from "../../lib/recs/score";
import { avail } from "./availability-fixture";

const card = (
  name: string,
  reading: "free" | "soft" | "hard" | "over" | null = null,
): RoleCard => ({
  oracleId: name.toLowerCase(),
  name,
  inclusionPct: 50,
  committedTo: null,
  availability: reading === null ? null : avail(reading),
});

describe("sortRoleCards", () => {
  it("leaves the incoming order alone for the shipped sort", () => {
    const cards = [card("A", "hard"), card("B"), card("C", "hard")];
    expect(sortRoleCards(cards, "played")).toBe(cards);
  });

  // Availability is the shipped order partitioned, not a second ranking: within
  // each group a card keeps its neighbours.
  it("puts the free cards first and holds the order inside each group", () => {
    const cards = [card("A", "hard"), card("B"), card("C", "hard"), card("D")];
    expect(sortRoleCards(cards, "availability").map((c) => c.name)).toEqual([
      "B", "D", "A", "C",
    ]);
  });

  // The whole point of the four-way read. Under the old partition on
  // `committedTo` a brew's soft want and a finished deck's sleeved claim were one
  // bucket, so two readings the marker draws differently sorted the same.
  it("ranks the four readings free, soft, hard, over", () => {
    const cards = [card("over", "over"), card("hard", "hard"), card("soft", "soft"), card("free", "free")];
    expect(sortRoleCards(cards, "availability").map((c) => c.name)).toEqual([
      "free", "soft", "hard", "over",
    ]);
  });

  // Null is NO ROW — an unowned card, a basic, or a read that could not reach.
  // On a panel built from the owned pool that is nothing to report, so it ranks
  // beside free rather than being treated as a claim.
  it("sorts a card with no availability row as free", () => {
    const cards = [card("claimed", "hard"), card("norow")];
    expect(sortRoleCards(cards, "availability").map((c) => c.name)).toEqual([
      "norow", "claimed",
    ]);
  });

  // Stability is what makes this a partition of `Most played` rather than a
  // re-rank, and it is asserted on a list long enough that an unstable engine
  // would show.
  it("keeps the incoming order within a bucket", () => {
    const cards = ["a", "b", "c", "d", "e", "f"].map((n) => card(n, "soft"));
    expect(sortRoleCards(cards, "availability").map((c) => c.name)).toEqual([
      "a", "b", "c", "d", "e", "f",
    ]);
  });
});
