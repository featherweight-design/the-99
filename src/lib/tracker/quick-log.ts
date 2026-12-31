import { quickLogHref } from "../games/landing";
import { logGameHref } from "../rule-zero/table-view";
import { placements, type GameState } from "./engine";
import type { PlaySeat } from "./seat";

/**
 * Log this game, for a game seated at /play (entry addendum, C6): the viewer's deck's Games tab with the player count
 * and their result filled in. A win is first place alone, a shared first is a draw, anything else a loss. With No deck
 * there is no deck to log against, so the result offers Start a new game and Back to Home instead. A game seated with friends
 * saved its result to their friends table (entry B2), so its link is that table's, as a Rule 0 table's Log this game is.
 */
export function playLogHref(state: GameState, players: readonly PlaySeat[], table: string | null = null): string | null {
  const you = players.find((p) => p.you);
  if (!you?.deckId) return null;
  if (table !== null) return logGameHref({ tableId: table, viewerDeckId: you.deckId });
  const places = placements(state);
  const mine = places.find((p) => p.seat === you.seat)?.place;
  const firsts = places.filter((p) => p.place === 1).length;
  const result = mine === 1 ? (firsts > 1 ? "draw" : "win") : "loss";
  // The game's start is the id its saved record carries, so the log can retire it from Home's card.
  const tracked = state.config.startedAt;
  return quickLogHref(you.deckId, tracked === undefined ? { podSize: players.length, result } : { podSize: players.length, result, tracked });
}
