import { quickLogHref } from "../games/landing";
import { placements, type GameState } from "./engine";
import type { PlaySeat } from "./seat";

/**
 * Log this game, for a game seated at /play (entry addendum, C6): the viewer's deck's Games tab with the player count
 * and their result filled in. A win is first place alone, a shared first is a draw, anything else a loss. With No deck
 * there is no deck to log against, so the result offers Rematch and Back to Home instead.
 */
export function playLogHref(state: GameState, players: readonly PlaySeat[]): string | null {
  const you = players.find((p) => p.you);
  if (!you?.deckId) return null;
  const places = placements(state);
  const mine = places.find((p) => p.seat === you.seat)?.place;
  const firsts = places.filter((p) => p.place === 1).length;
  const result = mine === 1 ? (firsts > 1 ? "draw" : "win") : "loss";
  return quickLogHref(you.deckId, { podSize: players.length, result });
}
