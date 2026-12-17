import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Per-deck card tags ride `deck_locks`' lifecycle (READINESS clarification 2), and the insert trigger on `deck_cards`
// forgets a dormant tag the moment its card comes back. So every Undo that re-inserts a card it took out must wake the
// card's tags BEFORE its insert, or the trigger wipes them. A STATIC test, as `prune-proxies.test.ts` is: the rule is
// about call sites, and `probe:locks`-style proof needs a real Postgres this suite does not have.

const src = (path: string) => readFileSync(path, "utf8");

/** The text of `name`'s body, from its declaration to the next top-level declaration. */
function body(source: string, name: string): string {
  const start = source.search(new RegExp(`(function|const) ${name}\\b`));
  expect(start, `${name} not found`).toBeGreaterThan(-1);
  const next = source.slice(start + 1).search(/\n(export )?(async )?(function|const) /);
  return next === -1 ? source.slice(start) : source.slice(start, start + 1 + next);
}

describe("the lock functions carry the tags", () => {
  const locks = src("src/lib/decks/locks.ts");
  it("a prune leaves tags dormant, a commit deletes them, a revival wakes them", () => {
    expect(body(locks, "pruneOrphanLocks")).toMatch(/update deck_card_tags t\s+set removed_at = now\(\)/);
    expect(body(locks, "clearDormantLocks")).toContain("delete from deck_card_tags where deck_id = ${deckId} and removed_at is not null");
    expect(body(locks, "reviveDormantLocks")).toContain("await reviveDormantTags(tx, deckId, oracleIds)");
    expect(body(locks, "reviveDormantTags")).toMatch(/update deck_card_tags\s+set removed_at = null/);
  });
});

describe("every Undo that re-inserts a card wakes its tags before the insert", () => {
  const SITES: Array<[path: string, fn: string, wake: string]> = [
    ["src/app/decks/actions.ts", "restoreAutoCards", "reviveDormantTags(tx, deckId, [...byId.keys()])"],
    ["src/lib/tuning/cuts-verdicts.ts", "undoCutItem", "reviveDormantTags(tx, deckId, [oracleId])"],
    ["src/lib/swaps/draft-swap.ts", "restoreSwap", "reviveDormantTags(tx, deckId, [cutOracleId])"],
    ["src/lib/tuning/v2/apply-set.ts", "undoPull", "reviveDormantTags(tx, p.sourceDeckId, [p.oracleId])"],
    ["src/lib/commander-change/undo-write.ts", "writeUndoPartnerAdd", "reviveDormantTags(tx, deckId, [cutOracleId])"],
    ["src/lib/decks/add-card.ts", "addCardToDeckFor", "reviveDormantTags(tx, deckId, [oracleId])"],
  ];
  for (const [path, fn, wake] of SITES) {
    it(`${fn} (${path})`, () => {
      const text = body(src(path), fn);
      const at = text.indexOf(wake);
      expect(at, `${fn} does not wake the tags`).toBeGreaterThan(-1);
      const insert = text.indexOf("tx.insert(deckCards)", at);
      expect(insert, `${fn} wakes the tags after its insert, or not before one`).toBeGreaterThan(at);
    });
  }

  it("the Maybeboard's Add to deck wakes tags only for a card sent out of the 99", () => {
    const fn = body(src("src/lib/decks/maybe.ts"), "promoteFor");
    expect(fn).toContain("const retag = before !== undefined && SENT_SOURCES.has(before.source)");
    expect(fn).toContain("{ relock: false, retag }");
  });
});
