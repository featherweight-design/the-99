import { describe, expect, it } from "vitest";

import { suggestedChangesV2Copy } from "../../copy/suggested-changes-v2";
import { appendSentence, bracketCard, removeSentence, GAME_NOTE_MAX, pickIndex, hasOverviewContent, newSetFacts, noticedChips, usualFor, type NoticedFacts, type NoticedRole } from "./intake";

const copy = suggestedChangesV2Copy.intake;

const role = (r: string, have: number, target: number, advisory = false): NoticedRole => ({
  role: r, label: r[0].toUpperCase() + r.slice(1), have, target, advisory,
});
const none: NoticedFacts = { roles: [], focuses: [], game: null };

describe("noticedChips", () => {
  it("draws nothing when there is nothing to say", () => {
    expect(noticedChips(none)).toEqual([]);
    // Every role at or over its target, and the land cell short but advisory.
    expect(noticedChips({ ...none, roles: [role("ramp", 10, 10), role("draw", 12, 10), role("land", 30, 36, true)] })).toEqual([]);
  });

  it("orders the four as the handoff does: worst role gap, focus, newest game note, second role gap", () => {
    const chips = noticedChips({
      roles: [role("ramp", 9, 10), role("draw", 7, 10), role("removal", 6, 10), role("wipes", 3, 3), role("land", 30, 36, true)],
      focuses: ["fixture focus"],
      game: { note: "ran out of cards by turn 7", date: "Oct 24" },
    });
    expect(chips.map((c) => c.id)).toEqual(["role:removal", "focus", "game", "role:draw"]);
    expect(chips[0]).toMatchObject({ kind: "role", text: copy.noticed.roleShortChip("removal"), meta: copy.noticed.roleOf(6, 10), sentence: copy.noticed.roleShort("removal", 6, 10) });
    expect(chips[1]).toMatchObject({ kind: "focus", text: copy.noticed.focusChip("fixture focus"), meta: copy.noticed.focusMeta, sentence: copy.noticed.focus("fixture focus") });
    expect(chips[2]).toMatchObject({ kind: "game", text: copy.noticed.gameChip("ran out of cards by turn 7"), meta: "Oct 24" });
    expect(chips[3]).toMatchObject({ kind: "role", text: copy.noticed.roleIsChip("Draw", 7, 10), meta: null, sentence: copy.noticed.roleShort("draw", 7, 10) });
  });

  it("breaks a tie between gaps by the mix's own order", () => {
    const chips = noticedChips({ ...none, roles: [role("ramp", 8, 10), role("draw", 8, 10)] });
    expect(chips.map((c) => c.id)).toEqual(["role:ramp", "role:draw"]);
  });

  it("clips a long game note and skips a blank one", () => {
    const long = "x".repeat(GAME_NOTE_MAX + 40);
    const [chip] = noticedChips({ ...none, game: { note: long, date: "Oct 2" } });
    expect([...chip.text].length).toBeLessThanOrEqual(GAME_NOTE_MAX + 2);
    expect(chip.text.endsWith("…”")).toBe(true);
    expect(noticedChips({ ...none, game: { note: "   ", date: "Oct 2" } })).toEqual([]);
  });
});

describe("noticedChips: New in (new cards for your decks G1, G2)", () => {
  const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
  const cards = (n: number) => Array.from({ length: n }, (_, i) => ({ oracleId: id(i + 1), name: `Card ${i + 1}` }));

  it("sits after the worst role gap, and the second gap is the one left out at five", () => {
    const chips = noticedChips({
      roles: [role("ramp", 9, 10), role("draw", 7, 10), role("removal", 6, 10)],
      focuses: ["fixture focus"],
      game: { note: "flooded", date: "Oct 24" },
      newSet: { name: "Fixture Set", cards: cards(2) },
    });
    expect(chips.map((c) => c.id)).toEqual(["role:removal", "new", "focus", "game"]);
    // Two picks take a chip each, within the four.
    const two = noticedChips({ ...none, roles: [role("removal", 6, 10), role("draw", 7, 10)], focuses: ["first focus", "second focus"], game: { note: "flooded", date: "Oct 24" } });
    expect(two.map((c) => c.id)).toEqual(["role:removal", "focus", "focus:2", "game"]);
    expect(two[2].meta).toBe(copy.noticed.focusMetaEach);
    expect(two[2].sentence).toBe(copy.noticed.focus("second focus"));
    // Four or fewer keep the second gap.
    expect(noticedChips({ ...none, roles: [role("ramp", 8, 10), role("draw", 7, 10)], newSet: { name: "Fixture Set", cards: [] } }).map((c) => c.id))
      .toEqual(["role:draw", "new", "role:ramp"]);
  });

  it("names the first three cards as tags and counts the rest", () => {
    const [chip] = noticedChips({ ...none, newSet: { name: "Fixture Set", cards: cards(5) } });
    expect(chip).toMatchObject({ kind: "new", text: "New in Fixture Set", meta: "5 cards" });
    expect(chip.sentence).toBe(`Consider the new Fixture Set cards: [[${id(1)}|Card 1]], [[${id(2)}|Card 2]], [[${id(3)}|Card 3]] and 2 more.`);
    expect(noticedChips({ ...none, newSet: { name: "S", cards: cards(2) } })[0].sentence).toBe(`Consider the new S cards: [[${id(1)}|Card 1]] and [[${id(2)}|Card 2]].`);
    expect(noticedChips({ ...none, newSet: { name: "S", cards: cards(1) } })[0]).toMatchObject({ meta: copy.noticed.newMeta(1), sentence: `Consider the new S cards: [[${id(1)}|Card 1]].` });
  });

  it("offers the set itself to a deck with no fits", () => {
    const [chip] = noticedChips({ ...none, newSet: { name: "Fixture Set", cards: [] } });
    expect(chip).toMatchObject({ meta: copy.noticed.newMetaOpen, sentence: copy.noticed.newSentenceOpen("Fixture Set") });
  });
});

describe("newSetFacts", () => {
  const live = { name: "Fixture Set", lastDay: "2027-01-12" };
  const s = (oracleId: string, newIn: typeof live | null = live) => ({ oracleId, name: `N ${oracleId}`, newIn });

  it("takes the live shelf's cards the deck does not hold, in the shelf's order", () => {
    expect(newSetFacts([s("b"), s("x", null), s("a"), s("c")], ["c"], null, "2026-12-18"))
      .toEqual({ name: "Fixture Set", cards: [{ oracleId: "b", name: "N b" }, { oracleId: "a", name: "N a" }] });
  });

  it("falls back to the newest set with no cards, and to nothing past every window", () => {
    expect(newSetFacts([s("x", null)], [], { name: "Recent", lastDay: "2026-12-20" }, "2026-12-18")).toEqual({ name: "Recent", cards: [] });
    expect(newSetFacts([s("a")], [], { name: "Recent", lastDay: "2027-01-12" }, "2027-01-13")).toBeNull();
    expect(newSetFacts([], [], null, "2026-12-18")).toBeNull();
  });
});

describe("removeSentence", () => {
  it("takes the sentence out with the space that joined it, and leaves the rest as written", () => {
    expect(removeSentence("Cut the legends. More removal.", "More removal.")).toEqual({ next: "Cut the legends." });
    expect(removeSentence("More removal. Cut the legends.", "More removal.")).toEqual({ next: "Cut the legends." });
    expect(removeSentence("More removal.", "More removal.")).toEqual({ next: "" });
    expect(removeSentence("A. More removal. B.", "More removal.")).toEqual({ next: "A. B." });
    expect(removeSentence("Cut the legends.", "More removal.")).toBeNull();
  });
});

describe("appendSentence", () => {
  it("appends at the end, after a space, never replacing typed words", () => {
    expect(appendSentence("", "More removal.", 500)).toEqual({ next: "More removal." });
    expect(appendSentence("Cut the legends.", "More removal.", 500)).toEqual({ next: "Cut the legends. More removal." });
    expect(appendSentence("Cut the legends. ", "More removal.", 500)).toEqual({ next: "Cut the legends. More removal." });
  });

  it("does nothing when the sentence is already there or would pass the cap", () => {
    expect(appendSentence("More removal. And more.", "More removal.", 500)).toBeNull();
    expect(appendSentence("abc", "More removal.", 10)).toBeNull();
  });

  it("measures a tag as its drawn name, and keeps the request within its tags (the New in chip)", () => {
    const tag = (n: number) => `[[0000000${n}-0000-4000-8000-000000000000|Card ${n}]]`;
    // 21 drawn characters ("Consider Card 1 next."), far more raw: it fits a room of 21 with an empty box.
    expect(appendSentence("", `Consider ${tag(1)} next.`, 21)).not.toBeNull();
    expect(appendSentence("", `Consider ${tag(1)} next.`, 20)).toBeNull();
    // Three tags already there: a sentence with one more is refused, a plain one still joins.
    const three = `${tag(1)} ${tag(2)} ${tag(3)}`;
    expect(appendSentence(three, `And ${tag(4)}.`, 500)).toBeNull();
    expect(appendSentence(three, "More removal.", 500)).not.toBeNull();
  });
});

describe("bracketCard", () => {
  const b = copy.bracket;
  const shape = (permits: Parameters<typeof bracketCard>[0]) => bracketCard(permits)!.options.map((o) => `${o.choice}:${o.target}`);

  it("at 1: Keep, then Up to 2, 3 and 4, and no Down", () => {
    expect(shape([1])).toEqual(["keep:1", "up:2", "up:3", "up:4"]);
    expect(bracketCard([1])!.now).toBe(b.now(1, "Exhibition"));
  });

  it("at 2: Keep at 2 · Battlecruiser first, Down to 1, Up to 3 and 4, each with its note", () => {
    const card = bracketCard([2])!;
    expect(shape([2])).toEqual(["keep:2", "down:1", "up:3", "up:4"]);
    expect(card.options.map((o) => o.label)).toEqual([b.keep(2, "Battlecruiser"), b.down(1, "Exhibition"), b.up(3, "Clash"), b.up(4, "High-Power")]);
    expect(card.options.map((o) => o.note)).toEqual([b.noteKeep(2, "Battlecruiser"), b.noteDown(1, "Exhibition"), b.noteUp(3, "Clash"), b.noteUp(4, "High-Power")]);
  });

  it("at 4: Keep, then Down to 3, 2 and 1, and no Up past High-Power", () => {
    expect(shape([4])).toEqual(["keep:4", "down:3", "down:2", "down:1"]);
  });

  it("over a range: Keep holds the range (aimed at its upper member), Down below it, Up above it", () => {
    const low = bracketCard([1, 2])!;
    expect(shape([1, 2])).toEqual(["keep:2", "up:3", "up:4"]);
    expect(low.now).toBe(b.nowRange(1, 2, "Exhibition or Battlecruiser"));
    expect(low.options[0].label).toBe(b.keepRange(1, 2, "Exhibition or Battlecruiser"));
    expect(low.options[0].mark).toBe(1);
    // Keep on a range carries its bottom; a single bracket, and every Down and Up, carry none.
    expect(low.options[0].low).toBe(1);
    expect(bracketCard([4, 5])!.options[0].low).toBe(4);
    expect(bracketCard([2])!.options[0].low).toBeUndefined();
    expect(low.options.slice(1).every((o) => o.low === undefined)).toBe(true);
    expect(shape([4, 5])).toEqual(["keep:5", "down:3", "down:2", "down:1"]);
  });

  it("is null with no reading", () => {
    expect(bracketCard([])).toBeNull();
  });
});

describe("hasOverviewContent", () => {
  it("reads an overview the run would: a strategy or Key cards", () => {
    const primer = (strategy: string[]) => ({ strategy, mulligan: { keep: [], sendBack: [] }, tips: [] });
    expect(hasOverviewContent(null)).toBe(false);
    expect(hasOverviewContent({ primer: null, keyCards: null })).toBe(false);
    expect(hasOverviewContent({ primer: primer([]), keyCards: [] })).toBe(false);
    expect(hasOverviewContent({ primer: primer(["Go wide."]), keyCards: null })).toBe(true);
    expect(hasOverviewContent({ primer: null, keyCards: [{} as never] })).toBe(true);
    expect(hasOverviewContent({ primer: null, keyCards: null, wins: { text: "Swing.", parts: [] } })).toBe(true);
  });
});

describe("usualFor", () => {
  it("gives the shorter hint up to 6, and the longer above that", () => {
    expect([5, 6].map(usualFor)).toEqual([copy.usual[5], copy.usual[5]]);
    expect([7, 15].map(usualFor)).toEqual([copy.usual[10], copy.usual[10]]);
  });
});

describe("a bracket the run's strategy needs", () => {
  const set = (...on: Parameters<typeof bracketCard>) => { const c = bracketCard(...on)!; return { on: c.options[pickIndex(c, { choice: "down", target: 1 })]!, open: c.options.filter((o) => !o.off).length }; };
  it("is the one choice, past High-Power too, whatever was picked before", () => {
    expect(set([3], 5)).toMatchObject({ on: { choice: "up", target: 5 }, open: 1 });
    expect(set([1, 2], 4)).toMatchObject({ on: { choice: "up", target: 4 }, open: 1 });
  });
  it("leaves a deck already there where it is", () => {
    expect(set([4, 5], 5)).toMatchObject({ on: { choice: "keep", target: 5, low: 4 }, open: 1 });
    expect(set([5], 4)).toMatchObject({ on: { choice: "keep", target: 5 }, open: 1 });
  });
});

describe("pickIndex", () => {
  it("holds a choice by identity across readings, and falls back to Keep when it is gone", () => {
    const at2 = bracketCard([2])!;
    const at3 = bracketCard([3])!;
    const down1 = { choice: "down" as const, target: 1 as const };
    expect(at2.options[pickIndex(at2, down1)]).toMatchObject(down1);
    expect(at3.options[pickIndex(at3, down1)]).toMatchObject(down1);
    expect(pickIndex(at3, null)).toBe(0);
    expect(pickIndex(bracketCard([4])!, { choice: "up", target: 3 })).toBe(0);
  });
});
