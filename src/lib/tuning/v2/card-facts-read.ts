import { and, eq, inArray, notInArray, sql } from "drizzle-orm";

import { db } from "../../../db";
import { cards } from "../../../db/schema";
import { listedText } from "../card-facts";
import type { EvidencePack } from "../evidence";

/**
 * What the catalog says about the cards a v2 run's evidence names (prompt v17, run 77eea9f4): which are Game Changers, and
 * the deck's own rules text. Without them the model cut Nadier's Nightblade from a Food deck for doing nothing with
 * tokens, and offered a banned card for "another Game Changer".
 */
export type RunCardFacts = ReadonlyMap<string, { text?: string; gameChanger: boolean }>;

/** A request that asks about Game Changers by name. */
export const asksGameChangers = (request: string): boolean => /\bgame[\s-]*changers?\b/i.test(request);

/** The pack with each deck card's rules text and the Game Changers marked in the decklist, the staples and the owned lists. A card with no facts read is left as it was. Pure. */
export function withCardFacts(pack: EvidencePack, facts: RunCardFacts, gameChangers: readonly string[] | null): EvidencePack {
  const mark = <T extends { oracleId: string }>(c: T): T => (facts.get(c.oracleId)?.gameChanger ? { ...c, gameChanger: true } : c);
  return {
    ...pack,
    cards: pack.cards.map((c) => {
      const text = facts.get(c.oracleId)?.text;
      return { ...mark(c), ...(text === undefined ? {} : { text }) };
    }),
    staples: pack.staples.map(mark),
    ...(pack.ownedCandidates ? { ownedCandidates: pack.ownedCandidates.map(mark) } : {}),
    ...(pack.ownedOffIndex ? { ownedOffIndex: pack.ownedOffIndex.map(mark) } : {}),
    ...(gameChangers && gameChangers.length > 0 ? { gameChangers: [...gameChangers] } : {}),
  };
}

/**
 * Reads the facts for a pack and applies them. The legal Game Changers the deck could take are listed only when the
 * request asks about them, so no other run is nudged toward one, and never on an owned-only run, whose additions come
 * from its owned lists (marked there).
 */
export async function readCardFacts(pack: EvidencePack, request: string): Promise<EvidencePack> {
  const deckIds = pack.cards.map((c) => c.oracleId);
  const ids = [...new Set([...deckIds, ...[pack.staples, pack.ownedCandidates ?? [], pack.ownedOffIndex ?? []].flatMap((l) => l.map((c) => c.oracleId))])];
  const [rows, changers] = await Promise.all([
    db.select({ oracleId: cards.oracleId, oracleText: cards.oracleText, gameChanger: cards.gameChanger }).from(cards).where(inArray(cards.oracleId, ids)),
    asksGameChangers(request) && !pack.limits.ownedOnly
      ? db.select({ name: cards.name }).from(cards).where(and(
        eq(cards.gameChanger, true), eq(cards.commanderLegal, true), notInArray(cards.oracleId, deckIds),
        sql`${cards.colorIdentity} <@ ${sql.param([...pack.colorIdentity])}::text[]`,
      )).orderBy(cards.name)
      : null,
  ]);
  const facts = new Map(rows.map((r) => [r.oracleId, { ...listedText(r.oracleText), gameChanger: r.gameChanger ?? false }]));
  return withCardFacts(pack, facts, changers?.map((c) => c.name) ?? null);
}
