import { and, inArray, lte } from "drizzle-orm";

import { db } from "../../db";
import { cards } from "../../db/schema";
import { loadPrices } from "../discovery/price";
import { reportSurvived } from "../sentry/survived";
import { PRIZED_MV, prizedSpells } from "../tuning/prized-spells";

/**
 * The deck's cheap spells no cut may take (`prizedSpells`). Priced at Mana Pool whatever the reader's store, so one deck
 * has one answer. Optional evidence: a failed read holds none, and the run goes on as it would have without the rule.
 */
export async function readPrizedSpells(oracleIds: readonly string[]): Promise<string[]> {
  if (oracleIds.length === 0) return [];
  try {
    const cheap = await db
      .select({ oracleId: cards.oracleId, typeLine: cards.typeLine, mv: cards.cmc, rank: cards.edhrecRank })
      .from(cards)
      .where(and(inArray(cards.oracleId, [...oracleIds]), lte(cards.cmc, PRIZED_MV)));
    const prices = await loadPrices(cheap.map((c) => c.oracleId), "manapool");
    return prizedSpells(cheap.map((c) => ({ ...c, cents: prices.get(c.oracleId)?.liveCents ?? null })));
  } catch (error) {
    reportSurvived("cuts.prized-read", error);
    return [];
  }
}
