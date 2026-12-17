// By tag (per-deck card tags T5, T6, READINESS clarifications 3 and 9): a card under every tag it carries, A to Z, the
// untagged last under a key no tag can take; and Suggested changes never reads a stored By tag.
import { describe, expect, it } from "vitest";

import { groupByTag, UNTAGGED_GROUP, type DeckDetailCard } from "./grouping";
import { isDeckGrouping, isRunGrouping } from "../copy/deck-sort";
import { deckCardTagsCopy } from "../copy/deck-card-tags";

const card = (oracleId: string, name: string) => ({ oracleId, name } as DeckDetailCard);

describe("groupByTag", () => {
  it("lists a card under each of its tags, A to Z, and the untagged last", () => {
    const tags: Record<string, string[]> = { a: ["Ramp", "Draw"], b: ["Ramp"] };
    const groups = groupByTag([card("c", "Cultivate"), card("b", "Arcane Signet"), card("a", "Sol Ring")], (id) => tags[id] ?? []);
    expect(groups.map(([k, cs]) => [k, cs.map((x) => x.oracleId)])).toEqual([
      ["Draw", ["a"]],
      ["Ramp", ["b", "a"]],
      [UNTAGGED_GROUP, ["c"]],
    ]);
  });

  it("keeps a tag named No tag apart from the untagged group (clarification 9)", () => {
    const groups = groupByTag([card("a", "A"), card("b", "B")], (id) => (id === "a" ? [deckCardTagsCopy.untagged] : []));
    expect(groups.map(([k]) => k)).toEqual([deckCardTagsCopy.untagged, UNTAGGED_GROUP]);
  });
});

describe("the stored grouping", () => {
  it("the deck list reads tag; Suggested changes does not (clarification 3)", () => {
    expect(isDeckGrouping("tag")).toBe(true);
    expect(isRunGrouping("tag")).toBe(false);
    expect(isRunGrouping("role")).toBe(true);
  });
});
