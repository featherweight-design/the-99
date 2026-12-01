import { describe, expect, it } from "vitest";
import { replay, type Action, type GameConfig } from "./engine";
import { playLogHref } from "./quick-log";
import type { PlaySeat } from "./seat";

const config = (n: number): GameConfig => ({
  tableId: "play",
  startingLife: 40,
  seats: Array.from({ length: n }, (_, i) => ({ seat: i + 1, commanders: 1 as const })),
  first: 1,
  layout: "phone-4-around",
});
const seat = (n: number, extra: Partial<PlaySeat> = {}): PlaySeat => ({ seat: n, you: false, name: `G${n}`, art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true, ...extra });
const you = (deckId?: string) => seat(1, { you: true, name: "You", guest: undefined, deck: "Mine", ...(deckId ? { deckId } : {}) });
const play = (n: number, ...actions: Action[]) => replay({ config: config(n), log: actions });

describe("Log this game from /play", () => {
  it("opens the viewer's deck's Games tab with a win when they are first alone", () => {
    const state = play(3, { t: "end", winners: [1] });
    expect(playLogHref(state, [you("deck-1"), seat(2), seat(3)])).toBe("/decks/deck-1?tab=games&players=3&result=win");
  });

  it("logs a shared first as a draw, and any other place as a loss", () => {
    expect(playLogHref(play(4, { t: "end", winners: [1, 2] }), [you("d"), seat(2), seat(3), seat(4)])).toBe("/decks/d?tab=games&players=4&result=draw");
    expect(playLogHref(play(2, { t: "end", winners: [2] }), [you("d"), seat(2)])).toBe("/decks/d?tab=games&players=2&result=loss");
  });

  it("offers no log with No deck", () => {
    expect(playLogHref(play(2, { t: "end", winners: [1] }), [you(), seat(2)])).toBeNull();
  });

  it("links a game seated with friends to its friends table, as a Rule 0 table's Log this game", () => {
    expect(playLogHref(play(2, { t: "end", winners: [1] }), [you("deck-1"), seat(2)], "t-1")).toBe("/decks/deck-1?tab=games&table=t-1");
    expect(playLogHref(play(2, { t: "end", winners: [1] }), [you(), seat(2)], "t-1")).toBeNull();
  });
});
