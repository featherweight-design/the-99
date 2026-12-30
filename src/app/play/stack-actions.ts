"use server";
// Card search for the stack guide in the life tracker. Every game card, legal in Commander or not: a table can play what it
// likes, and the guide only wants the card's name, its art and two facts from its text.
import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { cards } from "../../db/schema";
import { requireUserId } from "../../lib/auth";
import { isGameCardWhere } from "../../lib/cards/game-card-where";
import { nameSearch } from "../../lib/cards/name-search";
import { requestFlags } from "../../lib/flags/request";
import { countersSomething, isPermanent, SPLIT_SECOND, type StackCard } from "../../lib/rules/stack-card";
import { stackGuideEnabled } from "../../lib/rules/stack-flag";

const ROWS = 3;

export async function searchStackCards(query: string): Promise<StackCard[]> {
  const userId = await requireUserId();
  const match = typeof query === "string" ? nameSearch(query) : null;
  if (!match || !stackGuideEnabled(await requestFlags(userId))) return [];
  const rows = await db
    .select({ name: cards.name, art: cards.artCropUri, text: cards.oracleText, keywords: cards.keywords, typeLine: cards.typeLine })
    .from(cards)
    .leftJoin(match.flavorHits, eq(match.flavorHits.oracleId, cards.oracleId))
    .where(and(match.where, isGameCardWhere()))
    .orderBy(match.rank, cards.name)
    .limit(ROWS);
  return rows.map((r) => ({ name: r.name, art: r.art, counters: countersSomething(r.text), permanent: isPermanent(r.typeLine), splitSecond: r.keywords.includes(SPLIT_SECOND) }));
}
