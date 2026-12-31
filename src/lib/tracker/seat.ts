/**
 * One seat as the tracker draws it, and the copy of the table a game keeps from its Start (addendum, Snapshot rule):
 * seats, decks and art are copied when the game starts, so a reseat, a deck change, a late deck pick or a close does
 * not change a running game. The copy lives with the game on this device only, until the table's 6 am.
 */
import { namesKey, type ThirdPartyName } from "../person-name";

export type PlaySeat = {
  seat: number;
  you: boolean;
  name: string | ThirdPartyName;
  art: string | null;
  partnerArt: string | null;
  /** The commanders' card names (public card text), for the sheet's damage and tax rows. Empty with no deck. */
  commander: string;
  partner: string | null;
  /**
   * The second commander is a Background (opponent Background addendum, call 6): it is cast from the command zone, so
   * Tax keeps its row, but it is no creature and deals no commander damage, so Commander damage draws the commander alone.
   */
  partnerIsBackground?: boolean;
  /** The deck's name, as the table draws it (branded on every seat but the viewer's own), or null while the seat has no deck (S2). */
  deck: string | ThirdPartyName | null;
  /**
   * The seat's deck id, on a seat seated at /play (entry addendum, C6): the viewer's opens its Games tab from Log this
   * game, and a friend's is their pick again when Change reopens the sheet after a reload (entry B2).
   */
  deckId?: string;
  /** A friend's public id, on a seat seated at /play (entry B2): Change after a reload seats them again. */
  publicId?: string;
  /**
   * Seated by name on this device (entry addendum): no account and no deck, drawn with initials and the plain panel. A
   * guest's name is what the viewer typed; it stays in this device's storage and is never sent to the server.
   */
  guest?: true;
};

/**
 * Where everyone sat in the last game, as this game's seat numbers in that order, or undefined when the players are not
 * the same ones. Matched by player, never by seat number, which a reseat can hand to someone else.
 */
export function keptOrder(last: readonly PlaySeat[], seats: readonly PlaySeat[]): number[] | undefined {
  if (last.length !== seats.length) return undefined;
  const left = [...seats];
  const order: number[] = [];
  for (const p of last) {
    const i = left.findIndex((s) => samePlayer(p, s));
    if (i < 0) return undefined;
    order.push(left.splice(i, 1)[0].seat);
  }
  return order;
}

const samePlayer = (a: PlaySeat, b: PlaySeat): boolean =>
  a.you || b.you ? a.you === b.you : !!a.guest === !!b.guest && (a.publicId && b.publicId ? a.publicId === b.publicId : namesKey([a.name]) === namesKey([b.name]));

/** The table as the game started: its seats in turn order, and the server's sealed Start roster the result is saved against. */
export type TableSnapshot = {
  players: readonly PlaySeat[];
  roster: string;
  /** A /play game seated with friends (entry B2): the friends table its result saves to. Absent at a Rule 0 table, whose page names it. */
  table?: string;
  /** A rematch still on the roster of the game before it: it takes its own before its result is saved. */
  rosterDue?: true;
};

/**
 * The placements a table saves (`saveTableResult`): the engine's, less the guests, who hold no seat on the server
 * (entry B2), ranked again among the seats left. A place is 1 plus the seats kept that finished ahead, so ties stay ties
 * and the best kept seat is always first.
 */
export function tablePlacements(rows: readonly { seat: number; place: number }[], players: readonly PlaySeat[]): { seat: number; place: number }[] {
  const guests = new Set(players.filter((p) => p.guest).map((p) => p.seat));
  const kept = rows.filter((r) => !guests.has(r.seat));
  return kept.map((r) => ({ seat: r.seat, place: 1 + kept.filter((k) => k.place < r.place).length }));
}

/** Each cast of a commander from the command zone costs 2 more than the last. */
export const TAX_PER_CAST = 2;

/** Commander `cmdr` of a seat (1 is the partner), by card name, or null with no deck. */
export const commanderOf = (p: PlaySeat, cmdr: number): string | null => (cmdr === 1 && p.partner ? p.partner : p.commander || null);

/** How many of a seat's commanders can deal commander damage: a Background deals none. */
export const damageCommanders = (p: PlaySeat, commanders: number): number => (p.partnerIsBackground ? 1 : commanders);

/** The art of commander `cmdr` (1 is the partner's half). */
export const commanderArt = (p: PlaySeat, cmdr: number): string | null => (cmdr === 1 ? p.partnerArt : p.art);
