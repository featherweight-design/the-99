// What /play's Who's playing sheet needs from the server (life tracker entry addendum): the viewer's own decks, each
// with the commanders the tracker draws, and the deck their seat starts on. Only the viewer's own rows are read, so
// nothing here crosses to another account; friends come to the sheet through its seat source (B2, from the pod-less table lane A3 adds).
// Guests never reach the server: they are typed and kept on the device.

import { sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, deckGames, decks } from "../../db/schema";
import { startDeck } from "../social/rule-zero";
import { ownedDeckArt, type DeckArt } from "../social/rule-zero-art";

/** One of the viewer's decks as the sheet lists it and the tracker draws it. */
export type PlayDeck = {
  deckId: string;
  name: string;
  commander: { name: string; artCropUri: string | null };
  partner: { name: string; artCropUri: string | null; background: boolean } | null;
};

export type PlaySetup = {
  /** Newest first, as Rule 0's sheet lists a seat's decks. */
  decks: PlayDeck[];
  /** The deck the viewer's seat starts on (G8): the most recently played, else the most recently edited; null with no decks. */
  start: string | null;
};

/**
 * The viewer's decks, raw and aliased: the last-played subquery names its own table (`g`) and the outer one (`d`), so
 * Drizzle's single-table projection cannot drop the qualification and compare a column with itself.
 */
export function playDecksQuery(viewerId: string) {
  return sql`
    select d.id as "deckId", d.name, c.name as "commanderName", c.art_crop_uri as "commanderArt",
      p.name as "partnerName", p.art_crop_uri as "partnerArt", p.type_line as "partnerType",
      (select max(g.played_at) from ${deckGames} g where g.deck_id = d.id) as "lastPlayed", d.last_edited_at as "lastEdited"
    from ${decks} d
    join ${cards} c on c.oracle_id = d.commander_oracle_id
    left join ${cards} p on p.oracle_id = d.partner_oracle_id
    where d.user_id = ${viewerId}
    order by d.created_at desc, d.id`;
}

type Row = {
  deckId: string;
  name: string;
  commanderName: string;
  commanderArt: string | null;
  partnerName: string | null;
  partnerArt: string | null;
  partnerType: string | null;
  lastPlayed: string | Date | null;
  lastEdited: string | Date;
};

/**
 * The rows as the sheet and the seats draw them. `art` is each deck's commander and partner in the printing that deck
 * shows (`ownedDeckArt`: the deck's own pick when held, else the Collection's), as its /decks tile draws it; a deck or
 * half it does not cover keeps the oracle art the query read (#3566: the seats drew the oracle art for every deck).
 */
export function toPlaySetup(rows: readonly Row[], art: ReadonlyMap<string, DeckArt> = new Map()): PlaySetup {
  return {
    decks: rows.map((r) => ({
      deckId: r.deckId,
      name: r.name,
      commander: { name: r.commanderName, artCropUri: art.get(r.deckId)?.commander ?? r.commanderArt },
      partner: r.partnerName !== null
        ? { name: r.partnerName, artCropUri: art.get(r.deckId)?.partner ?? r.partnerArt, background: /\bBackground\b/.test(r.partnerType ?? "") }
        : null,
    })),
    start: startDeck(rows),
  };
}

/** The deck the seat starts on, given a `?deck=` request parameter. The parameter is honored only when it names one of
    the viewer's own decks (`decks` is already their rows alone); an array, a malformed id, another reader's deck or a
    deleted one all fall back to `start`, so nothing about a deck the viewer cannot see is confirmed or refused. */
export function preselectStart(decks: readonly PlayDeck[], start: string | null, param: string | string[] | undefined): string | null {
  return typeof param === "string" && decks.some((d) => d.deckId === param) ? param : start;
}

export async function loadPlaySetup(viewerId: string): Promise<PlaySetup> {
  const { rows } = await db.execute(playDecksQuery(viewerId));
  const own = rows as Row[];
  // The same resolution the friends' decks on this sheet get (`friendsSetup`). Fail-soft to the oracle art: a resolve
  // that throws, however it throws, never takes /play down with it.
  const art = await ownedDeckArt(viewerId, own.map((r) => r.deckId)).catch(() => new Map<string, DeckArt>());
  return toPlaySetup(own, art);
}

export { playMarker } from "./play-marker";
