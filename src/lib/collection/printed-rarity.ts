import { and, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type * as Db from "../../db";
import { cards, collectionItems, printings } from "../../db/schema";
import { reportSurvived } from "../sentry/survived";
import type { PrintedRarities } from "./with-printed-rarity";
import { rarityKey } from "./with-printed-rarity";

/** The holdings whose own printing has another rarity than the card's: the exact printing, else its set's representative. About 80 ms for 3,700 holdings (staging, warm). */
export function printedRarityQuery(db: Pick<typeof Db.db, "select">, userId: string) {
  const exact = alias(printings, "exact_printing");
  const representative = alias(printings, "representative_printing");
  const rarity = sql<string>`coalesce(${exact.rarity}, ${representative.rarity})`;
  return db
    .select({ oracleId: collectionItems.oracleId, setCode: collectionItems.setCode, rarity })
    .from(collectionItems)
    .innerJoin(cards, eq(cards.oracleId, collectionItems.oracleId))
    .leftJoin(exact, eq(exact.scryfallId, collectionItems.scryfallId))
    .leftJoin(representative, and(
      eq(representative.oracleId, collectionItems.oracleId),
      eq(representative.setCode, sql`lower(${collectionItems.setCode})`),
      eq(representative.isRepresentative, true),
    ))
    .where(and(eq(collectionItems.userId, userId), sql`${rarity} <> ${cards.rarity}`));
}

/** Null-safe: a failed read leaves every card its own (`cards.rarity`), never an error on the page. */
export async function loadPrintedRarities(userId: string): Promise<PrintedRarities> {
  try {
    const { db } = await import("../../db");
    return Object.fromEntries((await printedRarityQuery(db, userId)).map((r) => [rarityKey(r.oracleId, r.setCode), r.rarity]));
  } catch (error) {
    reportSurvived("collection.printed-rarity", error);
    return {};
  }
}
