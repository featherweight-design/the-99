import { inArray } from "drizzle-orm";
import { db } from "../../db";
import { cards } from "../../db/schema";
import { isNotLegal } from "./not-legal";
import { recordSoftFailure } from "../cache/soft-failure";

/**
 * Which of these cards draw the red "!" today (banned mark handoff, C1): one indexed read of the catalog's legality,
 * for a list whose rows do not come from `cards` (a version diff, an upload's dry run). Empty ids read nothing.
 * The mark is news, not the list: a failed read marks nothing (and is counted) rather than failing the list.
 */
export async function readNotLegalIds(oracleIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(oracleIds)];
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ oracleId: cards.oracleId, commanderLegal: cards.commanderLegal, unreleased: cards.unreleased, layout: cards.layout, typeLine: cards.typeLine })
    .from(cards)
    .where(inArray(cards.oracleId, ids))
    .catch(() => {
      recordSoftFailure();
      return [];
    });
  return new Set(rows.filter((c) => isNotLegal(c)).map((c) => c.oracleId));
}
