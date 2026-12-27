import { describe, expect, it } from "vitest";

import { isOver, replay } from "../tracker/engine";
import { demoGame, demoSeats } from "./tracker-game";

describe("demoGame", () => {
  it("opens five rounds in on the demo player's turn, with everyone still in", () => {
    const seats = demoSeats({ deckName: "Ashen Banner Parade", commander: { name: "Ashling, the Limitless" } });
    const state = replay(demoGame(seats, "any"));
    expect(state.round).toBe(5);
    expect(state.active).toBe(1);
    expect(state.monarch).toBe(1);
    expect(isOver(state)).toBe(false);
    expect(state.seats.map((s) => s.life)).toEqual([31, 23, 31, 46]);
  });

  it("marks no seat as the visitor's own", () => {
    expect(demoSeats({ deckName: "Deck", commander: null }).every((s) => !s.you)).toBe(true);
  });
});
