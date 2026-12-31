/**
 * A Rule 0 table's seats as the tracker draws them: the table's seat order, turned so the viewer's own seat is the one
 * nearest the bottom of the screen. The play page draws from it, and so does Start a new game when it reads the table
 * again, so both start a game on the same seats.
 */
import type { TableView } from "../social/rule-zero-table";
import type { PlaySeat } from "./seat";

export function playSeats(seats: TableView["seats"]): PlaySeat[] {
  const mine = Math.max(0, seats.findIndex((s) => s.you));
  return [...seats.slice(mine), ...seats.slice(0, mine)].map((s) => ({
    seat: s.seat,
    you: s.you,
    name: s.displayName,
    art: s.deck?.commander.artCropUri ?? null,
    partnerArt: s.deck?.partner?.artCropUri ?? null,
    commander: s.deck?.commander.name ?? "",
    partner: s.deck?.partner?.name ?? null,
    partnerIsBackground: s.deck?.partner?.background ?? false,
    deck: s.deck?.name ?? null,
  }));
}
