import { inArray } from "drizzle-orm";
import { reportSurvived } from "../sentry/survived";
import type { BrowseListCard } from "./browse";

type SetCodes = Pick<BrowseListCard, "primarySetCode" | "setCounts">;

/** Every set a card on the list can name, lowercase as `sets` stores it: the one drawn, and each it is held in (a pick can move it). */
export function setCodesOf(cards: readonly SetCodes[]): string[] {
  const codes = new Set<string>();
  for (const c of cards) {
    if (c.primarySetCode) codes.add(c.primarySetCode.toLowerCase());
    for (const [code] of c.setCounts) codes.add(code.toLowerCase());
  }
  return [...codes];
}

/** The rows as the list looks them up: by the uppercase code a card carries. A set with no symbol on file is left out. */
export const iconsByCode = (rows: readonly { code: string; iconSvgUri: string | null }[]): Record<string, string> =>
  Object.fromEntries(rows.flatMap((r) => (r.iconSvgUri ? [[r.code.toUpperCase(), r.iconSvgUri]] : [])));

/** The set symbols of these cards, tokens' sets included: one map for the list, never a uri on every card. A failed read draws none. */
export async function loadSetIcons(cards: readonly SetCodes[]): Promise<Record<string, string>> {
  const codes = setCodesOf(cards);
  if (codes.length === 0) return {};
  try {
    const { db } = await import("../../db");
    const { sets } = await import("../../db/schema");
    return iconsByCode(await db.select({ code: sets.code, iconSvgUri: sets.iconSvgUri }).from(sets).where(inArray(sets.code, codes)));
  } catch (error) {
    reportSurvived("collection.set-icons", error);
    return {};
  }
}
