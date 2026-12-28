/**
 * The saved half of the stand-ins sheet: a model reads an expensive card once, beside a shortlist of cheaper ones, and the
 * replacements it keeps are stored in `card_stand_ins` (docs/agents/stand-ins-read.md). No press calls a model. The rules in
 * `stand-ins.ts` still choose for a card with no saved list, and for every land.
 */
import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";

import { db } from "../../db";

/** `close` does the original's main job nearly as well; `fair` does it, clearly weaker or narrower. */
export type SavedPick = { id: string; fit: "close" | "fair" };

/** Cards cheaper than this are never read: the rules choose for them. */
export const READ_FROM_CENTS = 1000;

type HashedCard = { oracleId: string; name: string; mana_cost: string | null; type_line: string; oracle_text: string | null };
/** What a saved list was read from: the card's text, both faces. Not the prompt or the model, so changing either stales nothing. */
export const savedInputHash = (c: HashedCard): string =>
  createHash("sha256").update(JSON.stringify([c.oracleId, c.name, c.mana_cost, c.type_line, c.oracle_text])).digest("hex");

export type SavedRow = {
  oracle_id: string; picks: unknown; input_hash: string;
  name: string; mana_cost: string | null; type_line: string; oracle_text: string | null;
};

const isPick = (p: unknown): p is SavedPick =>
  typeof p === "object" && p !== null && "id" in p && typeof p.id === "string" && "fit" in p && (p.fit === "close" || p.fit === "fair");

/** The saved list, or null when it describes text the card no longer has, or is malformed: the rules choose then. */
export function freshPicks(row: SavedRow): SavedPick[] | null {
  if (!Array.isArray(row.picks) || !row.picks.every(isPick)) return null;
  return savedInputHash({ ...row, oracleId: row.oracle_id }) === row.input_hash ? row.picks : null;
}

/** The card's saved list, best first. Null when it was never read. An empty list says nothing cheaper replaces it. */
export async function readSavedPicks(oracleId: string): Promise<SavedPick[] | null> {
  const { rows } = await db.execute<SavedRow>(sql`
    select s.oracle_id, s.picks, s.input_hash, c.name, c.mana_cost, c.type_line, c.oracle_text
    from card_stand_ins s join cards c on c.oracle_id = s.oracle_id where s.oracle_id = ${oracleId}::uuid
  `);
  return rows[0] ? freshPicks(rows[0]) : null;
}
