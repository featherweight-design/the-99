import { describe, expect, it } from "vitest";
import { GAME_PARAM, LANDING_RING_MS, gameHref, gameLandingId, gameRowId, quickLogHref, quickLogPrefill } from "./landing";

const ID = "11111111-1111-4111-8111-111111111111";

describe("the landing on a deck's Games tab", () => {
  it("names the tab and the game, and a deck page reads the same pair back", () => {
    const href = gameHref("deck-1", ID);
    expect(href).toBe(`/decks/deck-1?tab=games&${GAME_PARAM}=${ID}`);
    const q = new URL(href, "https://x.test").searchParams;
    expect(gameLandingId({ tab: q.get("tab")!, game: q.get("game")! })).toBe(ID);
  });

  it("reads a game only while the URL names the Games tab, and only a uuid", () => {
    expect(gameLandingId({ game: ID })).toBeNull();
    expect(gameLandingId({ tab: "analysis", game: ID })).toBeNull();
    expect(gameLandingId({ tab: "games" })).toBeNull();
    expect(gameLandingId({ tab: "games", game: "not-a-uuid" })).toBeNull();
    expect(gameLandingId({ tab: "games", game: [ID, ID] })).toBeNull();
  });

  it("anchors a row by its game id and rings for two seconds", () => {
    expect(gameRowId(ID)).toBe(`game-${ID}`);
    expect(LANDING_RING_MS).toBe(2000);
  });
});

describe("a quick log from /play", () => {
  const read = (href: string) => Object.fromEntries(new URL(href, "https://x.test").searchParams);

  it("carries a tracked game's id whole, and reads it back only as a positive integer", () => {
    const href = quickLogHref("deck-1", { podSize: 4, result: "loss", tracked: 1764720000000 });
    expect(href).toBe("/decks/deck-1?tab=games&players=4&result=loss&tracked=1764720000000");
    expect(quickLogPrefill(read(href))).toEqual({ podSize: 4, result: "loss", tracked: 1764720000000 });
    expect(quickLogPrefill({ tab: "games", players: "4", result: "win", tracked: "12x" })).toEqual({ podSize: 4, result: "win" });
    expect(quickLogPrefill({ tab: "games", players: "4", result: "win", tracked: "0" })).toEqual({ podSize: 4, result: "win" });
  });

  it("carries the player count and the result, and the deck page reads the same pair back", () => {
    const href = quickLogHref("deck-1", { podSize: 4, result: "win" });
    expect(href).toBe("/decks/deck-1?tab=games&players=4&result=win");
    expect(quickLogPrefill(read(href))).toEqual({ podSize: 4, result: "win" });
  });

  it("reads only on the Games tab, and only a whole, valid pair", () => {
    expect(quickLogPrefill({ players: "4", result: "win" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: "4" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: "9", result: "win" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: "1", result: "win" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: "4.5", result: "win" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: "4", result: "tie" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: ["4", "5"], result: "win" })).toBeNull();
    expect(quickLogPrefill({ tab: "games", players: "2", result: "draw" })).toEqual({ podSize: 2, result: "draw" });
    expect(quickLogPrefill({ tab: "games", players: "8", result: "loss" })).toEqual({ podSize: 8, result: "loss" });
  });
});
