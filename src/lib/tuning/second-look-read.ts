import { inArray } from "drizzle-orm";

import { db } from "../../db";
import { cards } from "../../db/schema";
import { reportSurvived } from "../sentry/survived";
import { rulesText } from "./card-facts";
import type { LookRead } from "./second-look";

/** The facts the second look reads a line against: cost, type and whole rules text. SERVER-ONLY. The look is a check on a finished
 *  answer, so a failed read is reported and answers null: the answer stands unchecked. */
export const readLookCards: LookRead = async (oracleIds) => {
  if (oracleIds.length === 0) return new Map();
  try {
    const rows = await db
      .select({ id: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, text: cards.oracleText, mv: cards.cmc })
      .from(cards)
      .where(inArray(cards.oracleId, [...oracleIds]));
    return new Map(rows.map((r) => [r.id, { name: r.name, manaCost: r.manaCost, typeLine: r.typeLine, text: rulesText(r.text), ...(r.mv === null ? {} : { mv: Number(r.mv) }) }]));
  } catch (error) {
    reportSurvived("tuning.second-look-read", error);
    return null;
  }
};
