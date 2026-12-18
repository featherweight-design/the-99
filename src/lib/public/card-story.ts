import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { lorePieces, magicStoryPosts, printings, sets } from "../../db/schema";
import { shortDay } from "../lore/view";
import { loreOutWhere } from "./lore";

/**
 * The public card page's *The story* box (Lore handoff C1): the card's Card of the week piece, when one is out, and the
 * Wizards story an admin matched to the pictured printing's set (or its parent: a Commander set's story is its main set's).
 * Nothing about a person. Read per request, outside the cached card (`cached-card.ts`): a piece goes out at its Monday
 * 8 AM and a match lands when an admin saves it, neither of which moves the catalog generation the card cache keys on.
 */
export type CardStory = {
  lore: { title: string; href: string; when: string } | null;
  wizards: { title: string; href: string } | null;
};

/** A piece for this card (any printing of it) that is out: the same gate as `/lore` (`loreOutWhere`). */
export const cardPieceWhere = (oracleId: string, now: Date): SQL | undefined => and(loreOutWhere(now), eq(printings.oracleId, oracleId));

/** The set's own code and its parent's: a Commander set's story is its main set's. */
export const storyCodes = (setCode: string, parent: string | null | undefined): string[] => (parent && parent !== setCode ? [setCode, parent] : [setCode]);

/** Matched posts for those sets only (never a pending or "no set" post). */
export const setStoryWhere = (codes: string[]): SQL | undefined => and(eq(magicStoryPosts.match, "set"), inArray(magicStoryPosts.setCode, codes));

/** Oldest first: where the set's story starts. */
export const SET_STORY_ORDER = asc(magicStoryPosts.publishedAt);

/** The newest out piece whose card is this one (any printing of it). */
async function readCardPiece(oracleId: string, now: Date): Promise<CardStory["lore"]> {
  const [row] = await db
    .select({ title: lorePieces.title, slug: lorePieces.slug, publishAt: lorePieces.publishAt })
    .from(lorePieces)
    .innerJoin(printings, eq(printings.scryfallId, lorePieces.scryfallId))
    .where(cardPieceWhere(oracleId, now))
    .orderBy(desc(lorePieces.publishAt))
    .limit(1);
  if (!row?.slug) return null;
  return { title: row.title, href: `/lore/${row.slug}`, when: shortDay(row.publishAt.toISOString().slice(0, 10)) };
}

/** The first story post matched to the set or its parent: where the set's story starts. */
async function readSetStory(setCode: string): Promise<CardStory["wizards"]> {
  const [set] = await db.select({ parent: sets.parentSetCode }).from(sets).where(eq(sets.code, setCode)).limit(1);
  const codes = storyCodes(setCode, set?.parent);
  const [post] = await db
    .select({ title: magicStoryPosts.title, url: magicStoryPosts.url })
    .from(magicStoryPosts)
    .where(setStoryWhere(codes))
    .orderBy(SET_STORY_ORDER)
    .limit(1);
  return post ? { title: post.title, href: post.url } : null;
}

/**
 * Both rows, or null when neither has anything (the box is not drawn). `lore` follows `LORE_ENABLED` (off: no piece row,
 * the pages it would link 404); the Wizards row is a link out and needs no switch.
 */
export async function readCardStory(args: { oracleId: string; setCode: string | null; loreOn: boolean; now: Date }): Promise<CardStory | null> {
  const [lore, wizards] = await Promise.all([
    args.loreOn ? readCardPiece(args.oracleId, args.now) : Promise.resolve(null),
    args.setCode ? readSetStory(args.setCode) : Promise.resolve(null),
  ]);
  return lore || wizards ? { lore, wizards } : null;
}
