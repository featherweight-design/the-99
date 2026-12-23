import { describe, expect, it } from "vitest";
import { setMove, type MoveLine } from "./set-move";

const add = (id: string): MoveLine => ({ id, side: "add", oracleId: id });
const cut = (id: string): MoveLine => ({ id, side: "cut", oracleId: id });
const keep = { choice: "keep", target: 3 } as const;

/** A deck of `have` Game Changers; ids starting `gc` are Game Changers. None permits 1 and up, one to three 3 and up, more 4. */
const rules = (have: number) => (lines: readonly MoveLine[]) => {
  const n = lines.filter((l) => l.id.startsWith("gc")).reduce((sum, l) => sum + (l.side === "add" ? 1 : -1), have);
  return n <= 0 ? [2] : n <= 3 ? [3] : [4, 5];
};
const move = (have: number, picked: MoveLine[], open: MoveLine[], aim: Parameters<typeof setMove>[0]["aim"] = keep) =>
  setMove({ aim, picked, open, permitsWith: rules(have), after: rules(have)(picked) });

describe("setMove", () => {
  it("names the cut that lowers the bracket and the additions that would hold it", () => {
    expect(move(1, [add("a1"), cut("gc-gamble")], [add("gc-citadel"), add("a1"), add("a2"), cut("gc-gamble"), cut("c2")]))
      .toEqual({ to: 2, causeId: "gc-gamble", holdIds: ["gc-citadel"] });
  });
  it("names the addition that raises it and the cuts that make room", () => {
    expect(move(3, [add("gc-new"), cut("c1")], [add("gc-new"), cut("c1"), cut("gc-old")]))
      .toEqual({ to: 4, causeId: "gc-new", holdIds: ["gc-old"] });
  });
  it("offers no partner when none would hold it", () => {
    expect(move(1, [add("a1"), cut("gc-gamble")], [add("a1"), add("a2"), cut("gc-gamble")])!.holdIds).toEqual([]);
  });
  it("names no single card when more than one does it", () => {
    expect(move(2, [add("gc-1"), add("gc-2"), add("gc-3"), cut("c1"), cut("c2"), cut("c3")], [])).toEqual({ to: 4, causeId: null, holdIds: [] });
  });
  it("only offers a card that holds in the place of any pick", () => {
    // One more Game Changer in place of gc-1 leaves the deck with none too few.
    expect(move(2, [add("gc-1"), add("a1"), cut("gc-x"), cut("gc-y"), cut("gc-z")], [add("gc-2")])!.holdIds).toEqual([]);
  });
  it("is null while the set holds, for another aim, and when the deck was outside before any pick", () => {
    expect(move(1, [add("gc-citadel"), cut("gc-gamble")], [])).toBeNull();
    expect(move(1, [add("a1"), cut("gc-gamble")], [], { choice: "down", target: 2 })).toBeNull();
    expect(move(0, [add("a1"), cut("c1")], [])).toBeNull();
  });
  it("keeps a whole range", () => {
    expect(move(1, [add("a1"), cut("gc-gamble")], [], { choice: "keep", target: 3, low: 2 })).toBeNull();
  });
  it("names no card where the arithmetic disagrees with the real read", () => {
    expect(setMove({ aim: keep, picked: [add("a1"), cut("gc-gamble")], open: [add("gc-citadel")], permitsWith: rules(1), after: [1, 2] }))
      .toEqual({ to: 2, causeId: null, holdIds: [] });
  });
});
