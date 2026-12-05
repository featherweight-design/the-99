/**
 * Reads what `/decks/precons` draws: every precon's cards (catalog data, keyed on the catalog
 * generation through the page cache), and the reader's ownership and deck lists, which the page
 * cache keys on the reader's stamp. `summarisePrecons` does the rest.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, collectionItems, deckCards, decks, preconCards, precons, preconTokens, printings, tokenPrintings, tokens } from "../../db/schema";
import { summarisePrecons, type PreconRow, type PreconSource, type ReaderDeck } from "./list";
import { standingPreconAdds } from "./added";
import { pickAddedOn } from "./pick";

export type PreconList = {
  rows: PreconRow[];
  /** Precons listed, twins included: the denominator a reader never sees, kept for the probe. */
  listed: number;
  /** Whether the reader owns any card at all (L2 reads differently from a collection that misses). */
  hasCollection: boolean;
  newest: string | null;
  /**
   * The pick's read only (`boxes`): each row's newest standing precon add, keyed by row file (S17, `pickAddedOn`). Read
   * once for the whole list, in the list's own snapshot; `collection_history` moves the reader's stamp, so a Revert
   * retires the cached entry.
   */
  added?: Record<string, string>;
};

/** `db`, or a transaction on it: the list's reads run in one snapshot. */
export type Reader = Pick<typeof db, "select" | "selectDistinct">;

/**
 * The art a precon page draws for one of its cards: the precon's own printing, owned or not, and
 * the card's default art where the catalog lacks that printing. The one resolver for every precon
 * surface (the list's thumbs, the open precon's thumbs, rows, hover and card details), so no two of
 * them can show a card in two printings.
 */
export const preconArt = sql<string | null>`coalesce(${printings.imageUri}, ${cards.imageUri})`;

/** The same rule for the art crop: the precon's own printing's, else the catalog card's. The synopsis modal's head band
 *  (D5) draws the box commander from it, never the reader's copy. */
export const preconArtCrop = sql<string | null>`coalesce(${printings.artCropUri}, ${cards.artCropUri})`;

/** Every precon's cards, with the art `preconArt` resolves; apart so a test can render its SQL. */
export function preconCardFacts(q: Reader = db) {
  return q
    .select({
      fileName: preconCards.fileName,
      oracleId: preconCards.oracleId,
      isCommander: preconCards.isCommander,
      name: cards.name,
      typeLine: cards.typeLine,
      colorIdentity: cards.colorIdentity,
      imageUri: preconArt,
      imageUriSmall: printings.imageUriSmall,
    })
    .from(preconCards)
    .innerJoin(cards, eq(cards.oracleId, preconCards.oracleId))
    .leftJoin(printings, eq(printings.scryfallId, preconCards.scryfallId))
    .orderBy(preconCards.fileName, preconCards.position);
}

/**
 * Each box's copies and tokens, for the pick's foot. Tokens join as `readPreconForAddIn` joins them, so the foot
 * counts exactly what the add marks.
 */
export async function readBoxTotals(q: Reader = db): Promise<{ copies: Map<string, number>; tokens: Map<string, number> }> {
  const copies = await q.select({ fileName: preconCards.fileName, n: sql<number>`sum(${preconCards.quantity})::int` })
    .from(preconCards).groupBy(preconCards.fileName);
  const toks = await q.select({ fileName: preconTokens.fileName, n: sql<number>`sum(${preconTokens.quantity})::int` })
    .from(preconTokens)
    .innerJoin(tokenPrintings, eq(tokenPrintings.scryfallId, preconTokens.tokenPrintingId))
    .innerJoin(tokens, eq(tokens.oracleId, tokenPrintings.tokenOracleId))
    .groupBy(preconTokens.fileName);
  return { copies: new Map(copies.map((r) => [r.fileName, r.n])), tokens: new Map(toks.map((r) => [r.fileName, r.n])) };
}

export async function readPreconSources(q: Reader = db, opts: { boxes?: boolean } = {}): Promise<PreconSource[]> {
  const heads = await q.select().from(precons);
  const facts = await preconCardFacts(q);
  const totals = opts.boxes ? await readBoxTotals(q) : null;
  const byDeck = new Map<string, PreconSource["cards"]>();
  for (const f of facts) {
    const list = byDeck.get(f.fileName) ?? [];
    list.push({
      oracleId: f.oracleId,
      name: f.name,
      isCommander: f.isCommander,
      basic: /^Basic\b/.test(f.typeLine),
      colorIdentity: f.colorIdentity,
      imageUri: f.imageUri,
      imageUriSmall: f.imageUriSmall,
    });
    byDeck.set(f.fileName, list);
  }
  return heads.map((h) => ({
    fileName: h.fileName,
    name: h.name,
    setCode: h.setCode,
    releaseDate: h.releaseDate,
    twinOf: h.twinOf,
    unmappedCount: h.unmappedCount,
    cards: byDeck.get(h.fileName) ?? [],
    ...(totals ? { copies: totals.copies.get(h.fileName) ?? 0, tokens: totals.tokens.get(h.fileName) ?? 0 } : {}),
  }));
}

/** Every deck the reader holds, as the shared rule reads it: commanders and every card in the list,
 *  and the precon it is linked to. */
export async function readReaderDecks(userId: string, q: Reader = db): Promise<ReaderDeck[]> {
  const heads = await q
    .select({
      id: decks.id, name: decks.name, commander: decks.commanderOracleId, partner: decks.partnerOracleId,
      builtFrom: decks.builtFromPrecon,
    })
    .from(decks)
    .where(eq(decks.userId, userId));
  if (heads.length === 0) return [];
  const lines = await q
    .select({ deckId: deckCards.deckId, oracleId: deckCards.oracleId })
    .from(deckCards)
    .where(inArray(deckCards.deckId, heads.map((h) => h.id)));
  const byDeck = new Map<string, Set<string>>();
  for (const l of lines) {
    const set = byDeck.get(l.deckId) ?? new Set<string>();
    set.add(l.oracleId);
    byDeck.set(l.deckId, set);
  }
  return heads.map((h) => {
    const commanders = h.partner ? [h.commander, h.partner] : [h.commander];
    const list = byDeck.get(h.id) ?? new Set<string>();
    for (const c of commanders) list.add(c);
    return { id: h.id, name: h.name, commanders, cards: list, builtFrom: h.builtFrom };
  });
}

/** Every box and the plain edition it is a twin of: what the pick's add validates its request against. */
export function readPickCatalog(q: Reader = db) {
  return q.select({ fileName: precons.fileName, twinOf: precons.twinOf, name: precons.name }).from(precons);
}

/** The precon cards the reader owns, any printing (brief lock 6). One query, never a list of ids. */
export function ownedPreconCards(userId: string, q: Reader = db) {
  return q
    .selectDistinct({ oracleId: collectionItems.oracleId })
    .from(collectionItems)
    .where(and(
      eq(collectionItems.userId, userId),
      sql`exists (select 1 from ${preconCards} pc where pc.oracle_id = ${collectionItems.oracleId})`,
    ));
}

/** `boxes`: the pick's read (`?pick=own`), which adds each box's copies and tokens to its row. */
export async function loadPreconList(userId: string, opts: { boxes?: boolean } = {}): Promise<PreconList> {
  // One snapshot: an ingest or a deck edit committing between two of these reads would otherwise
  // summarise a state that never existed, and the page caches what this returns.
  return db.transaction(async (tx) => {
    const sources = await readPreconSources(tx, opts);
    const ownedRows = await ownedPreconCards(userId, tx);
    const any = await tx.select({ one: sql<number>`1` }).from(collectionItems).where(eq(collectionItems.userId, userId)).limit(1);
    // L2 draws no built lines: with no collection the page is a band and a column of zeros, and a
    // reader who cleared their collection still holds decks.
    const readerDecks = any.length > 0 ? await readReaderDecks(userId, tx) : [];
    const rows = summarisePrecons(sources, new Set(ownedRows.map((r) => r.oracleId)), readerDecks, opts);
    const newest = rows.reduce<string | null>((m, r) => (m === null || r.releaseDate > m ? r.releaseDate : m), null);
    if (!opts.boxes) return { rows, listed: sources.length, hasCollection: any.length > 0, newest };
    const added = pickAddedOn(rows, await standingPreconAdds(userId, tx));
    return { rows, listed: sources.length, hasCollection: any.length > 0, newest, added };
    // No `accessMode: "read only"`: on the pooled connection it leaks into the next transaction
    // (`READ_SNAPSHOT` in `decks/draft-state.ts` says how).
  }, { isolationLevel: "repeatable read" });
}
