// A game from /play (entry addendum, C6): `/decks/<id>?tab=games&players=4&result=win` opens the log form with the
// result and pod size checked; the two parameters leave the address on arrival; Cancel spends the fill, so the form
// opens plain the next time.
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GamesPanel } from "./games-panel";
import { summarizeGames, type DeckGame } from "../../lib/decks/games";
import { gameLogCopy } from "../../lib/copy/game-log";
import { quickLogPrefill } from "../../lib/games/landing";

vi.mock("../../app/decks/actions", () => ({ logGame: async () => ({ ok: true }), deleteGame: async () => ({ ok: true }) }));

const GAMES: DeckGame[] = [{ id: "g1", result: "loss", podSize: 3, playedAt: new Date("2026-09-01"), versionNumber: null, note: null, worked: [], hurt: [] }];
let search = "";
// The page validates the query and hands the fill down, as it does in the app.
const mount = (onQuickLogSpent = vi.fn()) => ({
  onQuickLogSpent,
  ...render(<GamesPanel deckId="deck_1" deck={{ name: "Fixture deck", artUri: null }} games={GAMES} summary={summarizeGames(GAMES)} quickLog={quickLogPrefill(Object.fromEntries(new URLSearchParams(search)))} onQuickLogSpent={onQuickLogSpent} />),
});
const group = (labelId: string) => document.querySelector(`[role='radiogroup'][aria-labelledby='${labelId}']`);

beforeEach(() => {
  search = "tab=games&players=4&result=win";
  window.history.replaceState(null, "", `/decks/deck_1?${search}`);
});

describe("GamesPanel: the fill from /play", () => {
  it("opens the form with the result and pod size checked, and tells the shell it is spent", () => {
    const { onQuickLogSpent } = mount();
    expect(onQuickLogSpent).toHaveBeenCalledTimes(1);
    expect(group("game-result-label")?.querySelector("[aria-checked='true']")?.textContent).toBe(gameLogCopy.form.won);
    expect(group("game-pod-label")?.querySelector("[aria-checked='true']")?.textContent).toBe("4");
  });

  it("takes the two parameters out of the address and keeps the tab", () => {
    mount();
    expect(window.location.search).toBe("?tab=games");
  });

  it("opens nothing for a malformed fill", () => {
    search = "tab=games&players=12&result=win";
    mount();
    expect(group("game-result-label")).toBeNull();
  });

  it("is spent by Cancel: the form opens plain the next time", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: gameLogCopy.form.cancel }));
    expect(group("game-result-label")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(gameLogCopy.form.open) }));
    expect(group("game-result-label")?.querySelector("[aria-checked='true']")).toBeNull();
  });
});
