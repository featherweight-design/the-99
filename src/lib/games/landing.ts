// The landing on a deck's Games tab from the cross-deck Games view (design handoff `design_handoff_the99_game_history`,
// Place W3 and W4): `/decks/<id>?tab=games&game=<id>` scrolls that game's row into view and rings it for two seconds.
// Pure, so the page, the view and a test share one definition of the URL and of what counts as a valid `game`.

import { RING_HOLD_MS } from "../ui/ring-timing";
import { isHistoryUuid } from "./history-rules";
import { POD_SIZE_MAX, POD_SIZE_MIN } from "../decks/game-seats";

export const GAME_PARAM = "game";

/** How long the arrival ring is held on the row, before its shared fade (`ring-timing.ts`). */
export const LANDING_RING_MS = RING_HOLD_MS;

/** The row's anchor on the Games tab. */
export const gameRowId = (gameId: string) => `game-${gameId}`;

/** A deck's Games tab at one game. */
export const gameHref = (deckId: string, gameId: string) =>
  `/decks/${encodeURIComponent(deckId)}?tab=games&${GAME_PARAM}=${encodeURIComponent(gameId)}`;

/**
 * The game a deck page's URL lands on: `game` read only while the URL names the Games tab, and only a uuid. Anything
 * else (a missing id, an array, a game of another deck) reads nothing, and the tab opens as it always has. Whether the
 * game is on this deck is the panel's: an id not among its rows rings nothing.
 */
export function gameLandingId(query: Record<string, string | string[] | undefined>): string | null {
  if (query.tab !== "games") return null;
  const game = query[GAME_PARAM];
  return isHistoryUuid(game) ? game : null;
}

/** A quick log's result, as the form names it. */
export type QuickResult = "win" | "loss" | "draw";

/**
 * The fill a quick log carries: the game's player count and the viewer's result, and, for a game the tracker saved with no
 * friends table, the game's start in ms (its id): the log it makes takes that game off Home's card.
 */
export type QuickLog = { podSize: number; result: QuickResult; tracked?: number };

const QUICK_RESULTS: readonly string[] = ["win", "loss", "draw"];

/**
 * A deck's Games tab with a game from /play filled in (life tracker entry addendum, C6): the player count and the
 * viewer's result. Nothing else rides along: a game seated only with guests never reaches the server, so who they were
 * stays on the device.
 */
export const quickLogHref = (deckId: string, log: QuickLog) =>
  `/decks/${encodeURIComponent(deckId)}?tab=games&players=${log.podSize}&result=${log.result}${log.tracked === undefined ? "" : `&tracked=${log.tracked}`}`;

/** The fill a deck page's URL carries (`quickLogHref`), read only on the Games tab and only whole; anything else is null. */
export function quickLogPrefill(query: Record<string, string | string[] | undefined>): QuickLog | null {
  if (query.tab !== "games") return null;
  const { players, result } = query;
  if (typeof players !== "string" || typeof result !== "string" || !/^\d$/.test(players) || !QUICK_RESULTS.includes(result)) return null;
  // The form's own pod range: a count it would clamp is not this link's.
  const podSize = Number(players);
  if (podSize < POD_SIZE_MIN || podSize > POD_SIZE_MAX) return null;
  // A tracked game's id rides only whole: anything but a positive integer is a link with no game behind it.
  const { tracked } = query;
  const trackedMs = typeof tracked === "string" && /^\d{1,15}$/.test(tracked) && Number(tracked) > 0 ? Number(tracked) : undefined;
  return trackedMs === undefined ? { podSize, result: result as QuickResult } : { podSize, result: result as QuickResult, tracked: trackedMs };
}
