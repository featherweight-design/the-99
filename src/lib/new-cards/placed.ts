import { sql } from "drizzle-orm";

import { db } from "../../db";
import type { NewCardsPlaced } from "./shape";

/**
 * Which of these cards the reader's decks have taken, and which sit on a Maybeboard: two indexed reads, for the page to ask
 * again after a card's details close (Find a deck there adds and sends too) without reading the whole match again.
 */
export async function loadPlaced(userId: string, ids: readonly string[]): Promise<NewCardsPlaced> {
  const list = sql.param([...ids]);
  const [taken, parked] = await Promise.all([
    db.execute<{ id: string }>(sql`
      select dc.oracle_id as id from deck_cards dc join decks d on d.id = dc.deck_id
      where d.user_id = ${userId} and dc.oracle_id = any(${list}::uuid[])
      union
      select x.id from decks d cross join lateral (values (d.commander_oracle_id), (d.partner_oracle_id)) x(id)
      where d.user_id = ${userId} and x.id = any(${list}::uuid[])`),
    db.execute<{ key: string }>(sql`
      select m.deck_id || ':' || m.oracle_id as key from deck_maybe_cards m join decks d on d.id = m.deck_id
      where d.user_id = ${userId} and m.oracle_id = any(${list}::uuid[])`),
  ]);
  return { taken: taken.rows.map((r) => r.id), parked: parked.rows.map((r) => r.key) };
}
