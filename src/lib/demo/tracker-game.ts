// The last step's game: four seats, a few rounds in. The demo player plays the deck the steps before built; the other three are made
// up, as the player is. Written as a log of the engine's own actions, so the table it opens on is one the tracker can reach, and
// Undo steps back through it.

import type { Action, Game } from "../tracker/engine";
import type { PlaySeat } from "../tracker/seat";
import { DEMO_PLAYER } from "./player";

const art = (id: string) => `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg`;
const friend = (seat: number, name: string, commander: string, printing: string): PlaySeat => ({ seat, you: false, name, art: art(printing), partnerArt: null, commander, partner: null, deck: commander });

/** The seats in turn order. `you` is off on the demo player's seat too: the table is Chandra's, not the visitor's. */
export function demoSeats(played: { deckName: string; commander: { name: string; artCropUri?: string | null } | null }): PlaySeat[] {
  return [
    { seat: 1, you: false, name: DEMO_PLAYER, art: played.commander?.artCropUri ?? null, partnerArt: null, commander: played.commander?.name ?? "", partner: null, deck: played.deckName },
    friend(2, "Jace", "Talrand, Sky Summoner", "1be3ed47-072e-481a-b3d9-dc232ac4b24f"),
    friend(3, "Liliana", "Meren of Clan Nel Toth", "508b1442-bf2c-4ad6-9bcf-bd894e081ab6"),
    friend(4, "Ajani", "Lathiel, the Bounteous Dawn", "29d3484f-abd1-43fe-99f8-e0fa0a7b6692"),
  ];
}

const turn: Action = { t: "endTurn" };
/** Five rounds in, on the demo player's turn. */
const LOG: readonly Action[] = [
  turn, turn, turn, turn,
  turn, { t: "life", seat: 1, delta: -3 }, turn, turn, { t: "life", seat: 4, delta: 6 }, turn,
  { t: "damage", seat: 2, from: 1, cmdr: 0, delta: 6 }, turn, turn, { t: "tax", seat: 3, cmdr: 0, delta: 1 }, turn, { t: "life", seat: 1, delta: -4 }, turn,
  { t: "damage", seat: 2, from: 1, cmdr: 0, delta: 6 }, { t: "life", seat: 3, delta: -9 }, { t: "monarch", seat: 1 }, turn, { t: "life", seat: 1, delta: -2 }, turn,
  { t: "counter", seat: 3, key: "experience", delta: 3 }, turn, { t: "life", seat: 2, delta: -5 }, turn,
];

export function demoGame(seats: readonly PlaySeat[], layout: string): Game {
  return {
    config: { tableId: "demo", startingLife: 40, first: 1, layout, turns: true, seats: seats.map((s) => ({ seat: s.seat, commanders: 1 as const })) },
    log: [...LOG],
  };
}
