// What the Maybeboard draws: the box's rows (owner scoped, see `readMaybe`) with each card's name, cost and picture, and
// whether the reader owns any copy. The picture is the one card details opens on (`chainArt`): the deck's pick, else the
// printing the reader owns, else the opening printing; `cards.image_uri` is one arbitrary printing per card. The owned flag is a fact about the collection, never a claim on a copy for this
// deck. Kept apart from `maybe.ts` (the moves) so the decklist's read path pulls in none of the write path.
import { notLegalFlag } from "../cards/not-legal";
import { inArray } from "drizzle-orm";

import { db } from "../../db";
import { cards } from "../../db/schema";
import { readMaybe } from "./maybe";
import { readOwnedOracleIds } from "./tuning-read";
import { chainArt } from "../cards/chain-art";
import type { Store } from "../stores/rows";

export type MaybeCard = {
  oracleId: string;
  name: string;
  manaCost: string | null;
  typeLine: string | null;
  owned: boolean;
  imageUri: string | null;
  /** Not legal in Commander (banned mark handoff, C2): the row and tile draw the `!`. Absent when legal. */
  notLegal?: true;
};

/** The deck's box, newest first, for its owner. A failed read is the caller's to catch: the box then draws nothing. */
export async function loadMaybeCards(userId: string, deckId: string, store: Store | Promise<Store>): Promise<MaybeCard[]> {
  const rows = await readMaybe(userId, deckId);
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.oracleId);
  const [meta, owned, art] = await Promise.all([
    db.select({
      oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, imageUri: cards.imageUri,
      layout: cards.layout, commanderLegal: cards.commanderLegal, unreleased: cards.unreleased,
    })
      .from(cards)
      .where(inArray(cards.oracleId, ids)),
    readOwnedOracleIds(userId, ids),
    // Fail-soft: a failed read answers an empty map and the row keeps the catalog's picture.
    chainArt(userId, deckId, ids, store),
  ]);
  const byId = new Map(meta.map((m) => [m.oracleId, m]));
  return rows.flatMap((r) => {
    const m = byId.get(r.oracleId);
    return m
      ? [{
        oracleId: r.oracleId, name: m.name, manaCost: m.manaCost, typeLine: m.typeLine, imageUri: art.get(r.oracleId) ?? m.imageUri, owned: owned.has(r.oracleId),
        ...notLegalFlag(m),
      }]
      : [];
  });
}
