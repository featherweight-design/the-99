import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { sets, tokenPrintings, tokens } from "../../db/schema";
import { isFinish, type Finish } from "../collection/key";
import { heldOfEffective } from "./deck-printings";
import { effectivePrintings, effectiveTotals, unnamedFoils } from "./hand";
import { straightQuotes } from "../cards/fold-name";
import { nameLike } from "../cards/name-like";

/**
 * The catalog reads behind the token side of the Add cards sheet and the Edit copies sheet (task 8.12, PR 3): finding a
 * token by name, choosing its printing, and checking that a printing a write names is one of that token's. The counts
 * come from the hand layer's effective reads (`hand.ts`), so a sheet shows what the collection screens do.
 */

export type TokenSearchResult = {
  tokenOracleId: string;
  name: string;
  typeLine: string;
  imageUri: string | null;
  /** The effective total the player holds, whatever layer says so. */
  owned: number;
};

/** The search's read, apart so a test reads its emitted SQL. `q` is the trimmed query. */
export function tokenSearchQuery(q: string) {
  const escaped = straightQuotes(q).replace(/[\\%_]/g, (m) => `\\${m}`);
  return db
    .select({
      tokenOracleId: tokens.oracleId,
      name: tokens.name,
      typeLine: tokens.typeLine,
      // The newest printing with art; one subquery per candidate, bounded by the limit below. Aliased and qualified.
      imageUri: sql<string | null>`(select tp.image_uri from token_printings tp left join sets s on s.code = tp.set_code where tp.token_oracle_id = ${tokens}.oracle_id and tp.image_uri is not null order by s.released_at desc nulls last, tp.set_code, tp.collector_number limit 1)`,
    })
    .from(tokens)
    .where(nameLike(tokens.name, q))
    .orderBy(sql`(case when lower(${tokens.name}) like ${`${escaped.toLowerCase()}%`} then 0 else 1 end)`, asc(tokens.name), asc(tokens.oracleId))
    .limit(20);
}

/** Every token whose name matches, owned or not, best match first; none for a query too short or too long to run. */
export async function searchCollectionTokens(userId: string, query: string): Promise<TokenSearchResult[]> {
  const q = query.trim();
  if (q.length < 2 || q.length > 100) return [];
  const rows = await tokenSearchQuery(q);
  const totals = await effectiveTotals(db, userId, rows.map((r) => r.tokenOracleId));
  return rows.map((r) => ({ ...r, owned: totals.get(r.tokenOracleId) ?? 0 }));
}

export type TokenPrintingChoice = {
  scryfallId: string;
  setCode: string;
  setName: string | null;
  collectorNumber: string;
  releasedAt: string | null;
  imageUri: string | null;
  finishes: Finish[];
  /** Copies the player effectively holds of this printing in every finish: each finish's hand row, else (nonfoil) the upload and precon holdings. */
  owned: number;
  /** Of `owned`, the copies held foil. */
  ownedFoil: number;
};

/** One printing the player holds of a token, as the Edit copies sheet's lines start from it. */
export type TokenHolding = { tokenPrintingId: string; finish: "nonfoil" | "foil"; quantity: number };

/**
 * The Edit copies sheet's start for one token: every catalog printing with the player's count of it, the holdings (the
 * printings held above 0, one per finish), the token's effective total and its unnamed foil count. All read in one pass over the same hand-layer rule.
 */
export async function loadTokenEditSheetData(
  userId: string,
  tokenOracleId: string,
): Promise<{ choices: TokenPrintingChoice[]; holdings: TokenHolding[]; total: number; foil: number } | null> {
  const [catalog, held, totals, unnamed] = await Promise.all([
    db
      .select({
        scryfallId: tokenPrintings.scryfallId, setCode: tokenPrintings.setCode, setName: sets.name,
        collectorNumber: tokenPrintings.collectorNumber, releasedAt: sets.releasedAt,
        imageUri: tokenPrintings.imageUri, finishes: tokenPrintings.finishes,
      })
      .from(tokenPrintings)
      // sets.code is the primary key: at most 1:1, so it multiplies no rows. A token set missing from `sets` keeps its row.
      .leftJoin(sets, eq(sets.code, tokenPrintings.setCode))
      .where(eq(tokenPrintings.tokenOracleId, tokenOracleId))
      .orderBy(sql`${sets.releasedAt} desc nulls last`, asc(tokenPrintings.setCode), asc(tokenPrintings.collectorNumber)),
    effectivePrintings(db, userId, { tokenIds: [tokenOracleId] }),
    effectiveTotals(db, userId, [tokenOracleId]),
    unnamedFoils(db, userId, [tokenOracleId]),
  ]);
  const [known] = await db.select({ id: tokens.oracleId }).from(tokens).where(eq(tokens.oracleId, tokenOracleId));
  if (!known) return null;
  const owned = new Map(heldOfEffective(held).map((h) => [h.tokenPrintingId, h]));
  return {
    choices: catalog.map((p) => ({ ...p, finishes: p.finishes.filter(isFinish), owned: owned.get(p.scryfallId)?.quantity ?? 0, ownedFoil: owned.get(p.scryfallId)?.foil ?? 0 })),
    holdings: held.map((h) => ({ tokenPrintingId: h.tokenPrintingId, finish: h.finish, quantity: h.quantity })),
    total: totals.get(tokenOracleId) ?? 0,
    // Copies held foil that name no printing (a "No printing recorded" line's foil).
    foil: Math.min(unnamed.get(tokenOracleId) ?? 0, totals.get(tokenOracleId) ?? 0),
  };
}

/**
 * The token each named printing belongs to, for a write to check that a printing is the token's it says. A printing
 * the catalog does not hold is absent from the map.
 */
export async function resolveTokenPrintings(printingIds: readonly string[]): Promise<Map<string, string>> {
  if (printingIds.length === 0) return new Map();
  const rows = await db
    .select({ scryfallId: tokenPrintings.scryfallId, tokenOracleId: tokenPrintings.tokenOracleId })
    .from(tokenPrintings)
    .where(inArray(tokenPrintings.scryfallId, [...printingIds]));
  return new Map(rows.map((r) => [r.scryfallId, r.tokenOracleId]));
}

/** The tokens of these ids the catalog holds; a write refuses the rest. */
export async function existingTokens(tokenOracleIds: readonly string[]): Promise<Set<string>> {
  if (tokenOracleIds.length === 0) return new Set();
  const rows = await db.select({ id: tokens.oracleId }).from(tokens).where(and(inArray(tokens.oracleId, [...tokenOracleIds])));
  return new Set(rows.map((r) => r.id));
}
