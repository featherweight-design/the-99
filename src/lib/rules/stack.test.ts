// The stack guide's engine against real situations players argued about (the cold review of 2026-12-28), numbered as there.
// Each was settled by the official rules of Nov 6, 2026. The ones left out turn on a card's own text, which this never reads.
import { describe, expect, it } from "vitest";
import { ANSWERS, stackGuideCopy } from "../copy/stack-guide";
import { EXAMPLE_ACTIVE, EXAMPLE_SEATS, EXAMPLE_STEPS } from "./example";
import { begun, frames, newStack, picksOrder, replay, RULE, splitSecond, step, syncStack, undoStack, type Event, type NewItem, type StackState } from "./stack";
import { countersAs, countersSomething, isPermanent } from "./stack-card";

const item = (name: string, seat: number, x: Partial<NewItem> = {}): NewItem => ({ name, seat, kind: "spell", ...x });
const cast = (name: string, seat: number, x: Partial<NewItem> = {}): Event => ({ t: "play", item: item(name, seat, x) });
const triggers = (...of: [string, number, Partial<NewItem>?][]): Event => ({ t: "triggers", items: of.map(([n, seat, x]) => item(n, seat, { kind: "trigger", ...x })) });
const pass: Event = { t: "pass" };
const everyone: Event = { t: "everyone" };
const table = [0, 1, 2, 3];
const game = (active: number, events: readonly Event[], order: readonly number[] = table) => replay(newStack(order, active), events);
const pile = (s: StackState) => s.stack.map((i) => i.name);

describe("who has priority", () => {
  it("1: whoever casts a spell gets the first chance to add more", () => expect(game(0, [cast("a", 0)]).priority).toBe(0));
  it("2: passes go round the table, and a response starts from whoever made it", () => {
    let s = game(0, [cast("Vandalblast", 0)]);
    const seen = [s.priority];
    for (let i = 0; i < 3; i++) seen.push((s = step(s, pass)).priority);
    expect(seen).toEqual([0, 1, 2, 3]);
    expect(game(0, [cast("Vandalblast", 0), pass, cast("reply", 2)]).priority).toBe(2);
  });
  it("3: after anything resolves, the player whose turn it is goes first", () => expect(game(0, [cast("Bears", 0), cast("Brainstorm", 1), cast("Bolt", 2), everyone]).priority).toBe(0));
  it("4: a countered counterspell leaves the first spell waiting, with another chance to act", () => {
    const s = game(0, [cast("Opt", 0), cast("Denial", 1), cast("Offer", 0), everyone, { t: "countered", id: 2 }], [0, 1]);
    expect([s.priority, pile(s), step(s, pass).priority]).toEqual([0, ["Opt"], 1]);
  });
  it("5: everyone passing resolves only the top one", () => {
    const s = game(0, [cast("Spasm", 0), pass, pass, pass, cast("Counterspell", 3), cast("Cancel", 0), everyone]);
    expect([s.passed, pile(s)]).toEqual([[], ["Spasm", "Counterspell"]]);
  });
  it("6, 7: what is under a spell or an ability stays there", () => {
    expect(pile(game(0, [cast("x", 0), cast("Grace", 1), everyone]))).toEqual(["x"]);
    const s = game(1, [cast("x", 1), cast("Arcanis", 0, { kind: "ability" }), everyone]);
    expect([pile(s), s.priority]).toEqual([["x"], 1]);
  });
  it("8: a response wipes every pass", () => {
    const s = game(0, [cast("Trinisphere", 0), pass, pass]);
    expect([s.passed, step(s, cast("reply", 2)).passed]).toEqual([[0, 1], []]);
  });
  it("9, 17: tapping for mana makes everyone pass again, and the same player still acts", () => {
    const s = game(0, [cast("Griselbrand", 0, { kind: "ability" }), pass, { t: "special" }, pass], [0, 1]);
    expect([pile(s), s.priority]).toEqual([["Griselbrand"], 0]);
    expect(game(0, [cast("x", 0), pass, { t: "special" }]).priority).toBe(1);
  });
});

describe("triggers together", () => {
  it("10: one set off by another goes on after the rest", () => expect(pile(game(1, [triggers(["chained", 1, { chained: true }], ["mine1", 0], ["mine2", 0])]))).toEqual(["mine1", "mine2", "chained"]));
  it("11, 12, 13: the player whose turn it is puts theirs on first, then round the table", () => {
    expect(pile(game(0, [triggers(["Mine", 1], ["Marauder", 0])], [0, 1]))).toEqual(["Marauder", "Mine"]);
    expect(pile(game(0, [triggers(["Aff1", 1], ["Emissary", 0], ["Aff2", 1])], [0, 1]))).toEqual(["Emissary", "Aff1", "Aff2"]);
    expect(pile(game(1, [triggers(["p0", 0], ["p2", 2], ["p1", 1])]))).toEqual(["p1", "p2", "p0"]);
  });
  it("14: a player with two picks their order, and only that player", () => {
    expect(pile(game(0, [triggers(["Gut", 0], ["Ogre", 0])])).at(-1)).toBe("Ogre");
    expect(picksOrder([item("a", 0), item("b", 1), item("c", 0)])).toEqual([0]);
    expect(picksOrder([item("a", 0), item("b", 0, { chained: true })])).toEqual([]);
  });
  it("15: ward goes above the spell that set it off, and priority stays where it was", () => {
    const s = game(0, [cast("Swords", 0), triggers(["ward", 1])]);
    expect([pile(s).at(-1), s.priority]).toEqual(["ward", 0]);
  });
  it("16: split second holds while triggers join it", () => expect(splitSecond(game(0, [cast("Grip", 1, { splitSecond: true }), triggers(["t", 2])]))?.name).toBe("Grip"));
  it("18: a trigger doesn't need its creature", () => expect(pile(game(0, [triggers(["annihilator", 0]), cast("kill", 1), everyone]))).toEqual(["annihilator"]));
});

describe("a player leaving", () => {
  it("20: takes what they had on the stack with them", () => {
    const s = game(1, [cast("orig", 1), cast("copy", 0), { t: "out", seat: 0 }]);
    expect([pile(s), s.priority]).toEqual([["orig"], 1]);
  });
  it("hands their turn's first chance, and their priority, to the next player", () => {
    expect(game(2, [cast("x", 0), { t: "out", seat: 2 }, everyone]).priority).toBe(3);
    expect(game(3, [cast("x", 0), { t: "out", seat: 3 }, everyone]).priority).toBe(0);
    expect(game(0, [cast("x", 0), pass, pass, { t: "out", seat: 2 }]).priority).toBe(3);
  });
  it("follows the table, not the seat numbers", () => expect(game(4, [cast("x", 2), { t: "out", seat: 4 }, everyone], [2, 4, 1, 3]).priority).toBe(1));
});

describe("the question after something resolves", () => {
  it("is asked only when it can have countered something still there", () => {
    expect(game(0, [cast("x", 0), cast("Counterspell", 1, { counters: true }), everyone]).askCountered).toBe(true);
    expect(game(0, [cast("x", 0), cast("typed", 1), everyone]).askCountered).toBe(true);
    expect(game(0, [cast("x", 0), cast("Bolt", 1, { counters: false }), everyone]).askCountered).toBe(false);
    expect(game(0, [cast("Counterspell", 1, { counters: true }), everyone]).askCountered).toBe(false);
  });
  it("reads a card's own text for it", () => {
    for (const t of ["Counter target spell.", "Counter up to one target spell.", "Counter it unless its controller pays {2}.", "Whenever this is a target, counter that spell."]) expect(countersSomething(t), t).toBe(true);
    for (const t of ["Put a +1/+1 counter on target creature.", "This spell can't be countered.", "Move a counter from it.", "Whenever you put a -1/-1 counter on a creature, draw a card.", null]) expect(countersSomething(t), String(t)).toBe(false);
    expect([isPermanent("Legendary Creature — Snake"), isPermanent("Instant"), isPermanent("Sorcery // Land")]).toEqual([true, false, false]);
    const mystic = { name: "Mystic Snake", art: null, counters: true, permanent: true, splitSecond: false };
    expect([countersAs(mystic, "spell"), countersAs(mystic, "trigger")]).toEqual([false, true]);
  });
});

describe("the stack kept beside the game", () => {
  const start = syncStack(null, table, [], 1);
  const added = { ...start, events: [cast("a", 1), pass, cast("b", 2)] };
  it("is still there when the guide opens again on the same turn", () => expect(syncStack(added, table, [], 1).events).toEqual(added.events));
  it("starts over on a new turn, or at another table", () => {
    expect(syncStack(added, table, [], 2).events).toEqual([]);
    expect(syncStack(added, [0, 1, 2], [], 1).events).toEqual([]);
  });
  it("drops what a player had when they go out, once, and gives it back when that is undone", () => {
    const gone = syncStack(added, table, [2], 1);
    expect(pile(replay(gone.start, gone.events))).toEqual(["a"]);
    expect(syncStack(gone, table, [2], 1).events).toEqual(gone.events);
    const back = syncStack(gone, table, [], 1);
    expect(pile(replay(back.start, back.events))).toEqual(["a", "b"]);
  });
  it("opens empty with a player already out, who isn't in the order", () => {
    const s = syncStack(null, table, [3], 1);
    expect(begun(s.events)).toBe(false);
    expect(replay(s.start, s.events).order).toEqual([0, 1, 2]);
  });
  it("undoes what the table added, never a player going out", () => {
    const events: Event[] = [cast("a", 1), { t: "out", seat: 2 }];
    expect(undoStack(events)).toEqual([{ t: "out", seat: 2 }]);
    expect(undoStack([{ t: "out", seat: 2 }])).toEqual([{ t: "out", seat: 2 }]);
  });
});

describe("the example", () => {
  it("has a line for each step, passes one player at a time, and ends with Craterhoof through", () => {
    expect(EXAMPLE_STEPS).toHaveLength(stackGuideCopy.example.steps.length);
    const start = newStack(EXAMPLE_SEATS.map((s) => s.seat), EXAMPLE_ACTIVE);
    const all = frames(start, EXAMPLE_STEPS.flat());
    expect(all.filter((f) => f.allPassed)).toHaveLength(2);
    expect(all.at(-1)!.state).toEqual(replay(start, EXAMPLE_STEPS.flat()));
    expect(all.at(-1)!.state.resolved?.name).toBe("Craterhoof Behemoth");
  });
});

it("cites a rule by number everywhere", () => {
  for (const n of [...Object.values(RULE), ...ANSWERS.map((a) => a.rule)]) expect(n).toMatch(/^\d{3}\.\d{1,2}[a-z]?$/);
});
