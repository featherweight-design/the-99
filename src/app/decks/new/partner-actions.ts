"use server";

import { eq } from "drizzle-orm";
import { db } from "../../../db";
import { cards } from "../../../db/schema";
import { requireUserId } from "../../../lib/auth";
import { loadPartnerChoices, type PartnerChoices } from "../../../lib/decks/partner-choices";
import { isCommanderCandidate } from "../../../lib/recs/score";
import { isUuid } from "../../../lib/uuid";

/**
 * Who can lead beside the commander the reader picked on New deck: the list the screen a commander's page opens is handed.
 * PUBLIC ENDPOINT: the reader's own session scopes what they own, and the id is checked as the create checks it. Null when
 * nothing pairs with it.
 */
export async function partnerChoicesAction(commanderOracleId: string): Promise<PartnerChoices | null> {
  const userId = await requireUserId();
  if (!isUuid(commanderOracleId)) throw new Error("commander not found");
  const [commander] = await db.select().from(cards).where(eq(cards.oracleId, commanderOracleId));
  if (!commander || !commander.commanderLegal || !isCommanderCandidate(commander)) throw new Error("commander not found");
  return loadPartnerChoices(userId, commander);
}
