import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, collectionItems, tokenPrintings, tokens } from "../../db/schema";
import { chooseTokenPrinting, heldOfEffective, orderHeld, type HeldTokenPrinting } from "../tokens/deck-printings";
import { effectivePrintings, heldTokenTotals, type EffectivePrinting, type HeldTokenTotal } from "../tokens/hand";
import type { ExportRow } from "./export-csv";
import type { Finish } from "./key";

/**
 * What the collection export reads (design handoff `collection_export`). Every read is rooted in ONE reader's own
 * rows by their Clerk id, which the route takes from the session: nothing here reads another player's data.
 *
 * Cards stream in keyset pages over `collection_items`' primary key, so a collection of any size is never held
 * whole. The token layer is small and is read whole, BEFORE the response's first byte, so a failure there is a
 * plain error response and not a file cut short.
 *
 * The pages are separate statements, not one snapshot: a Replace upload landing mid-download can leave a file that
 * mixes the old and new collection. The download is one short read in practice and the player starts it themselves;
 * a pooled HTTP driver cannot hold one transaction across a stream.
 *
 * Never read `collection_history.token_rows`: that column is the History's record of changes, not what is held.
 */

export const CARD_PAGE = 2_000;

type CardCursor = { oracleId: string; setCode: string; collectorNumber: string; finish: Finish };
export type CardPage = { rows: ExportRow[]; next: CardCursor | null };

/**
 * One page of the reader's card holdings after `after`, in primary-key order (the order a keyset can resume from).
 * One export row per holding: two finishes, or two conditions, of one printing are separate `collection_items` rows
 * and stay separate here.
 */
export async function loadCardPage(userId: string, after: CardCursor | null, limit: number = CARD_PAGE): Promise<CardPage> {
  const past = after
    ? sql`(${collectionItems.oracleId}, ${collectionItems.setCode}, ${collectionItems.collectorNumber}, ${collectionItems.finish})
        > (${after.oracleId}::uuid, ${after.setCode}, ${after.collectorNumber}, ${after.finish})`
    : undefined;
  const found = await db
    .select({
      oracleId: collectionItems.oracleId, name: cards.name, setCode: collectionItems.setCode,
      collectorNumber: collectionItems.collectorNumber, quantity: collectionItems.quantity, finish: collectionItems.finish,
      condition: collectionItems.condition, scryfallId: collectionItems.scryfallId,
    })
    .from(collectionItems)
    .innerJoin(cards, eq(cards.oracleId, collectionItems.oracleId))
    .where(and(eq(collectionItems.userId, userId), past))
    .orderBy(asc(collectionItems.oracleId), asc(collectionItems.setCode), asc(collectionItems.collectorNumber), asc(collectionItems.finish))
    .limit(limit);
  const last = found[found.length - 1];
  return {
    rows: found.map((r) => ({
      type: "Card" as const, name: r.name, setCode: r.setCode, collectorNumber: r.collectorNumber, quantity: r.quantity,
      finish: r.finish, condition: r.condition, scryfallId: r.scryfallId,
    })),
    next: found.length === limit && last
      ? { oracleId: last.oracleId, setCode: last.setCode, collectorNumber: last.collectorNumber, finish: last.finish }
      : null,
  };
}

export type TokenPrintingFacts = { scryfallId: string; tokenOracleId: string; setCode: string; collectorNumber: string; imageUri: string | null };

/**
 * The pure half: each held token as export rows, one per printing, every one carrying a printing id (the matcher finds
 * a token by it alone). A token's effective total is what Cards shows, so it is what the file adds up to:
 *   - the printings the player holds (`effective`) are written at their counts, most copies first, and never past
 *     the total (a hand count set below the printings' sum wins);
 *   - what the total holds beyond them (a hand count with no printing breakdown, or one over their sum) goes to the
 *     printing the deck's token row would draw (`chooseTokenPrinting`: most-held with art, else the catalog's first);
 *   - a token the catalog no longer names, or with no printing at all, cannot be written with an id and is counted
 *     in `skipped`.
 * A hand zero is not in `held`, so an unmarked token is never written.
 */
export function resolveTokenRows(
  held: readonly Pick<HeldTokenTotal, "tokenOracleId" | "total">[],
  names: ReadonlyMap<string, string>,
  printings: readonly TokenPrintingFacts[],
  effective: readonly EffectivePrinting[],
): { rows: ExportRow[]; skipped: number } {
  const byToken = new Map<string, TokenPrintingFacts[]>();
  for (const p of printings) byToken.set(p.tokenOracleId, [...(byToken.get(p.tokenOracleId) ?? []), p]);
  const heldByToken = new Map<string, HeldTokenPrinting[]>();
  const tokenOf = new Map(effective.map((e) => [e.tokenPrintingId, e.tokenOracleId]));
  // A token exports as nonfoil rows (CSV foil is out of scope): a printing's copies across finishes are one row.
  for (const h of heldOfEffective(effective)) {
    const id = tokenOf.get(h.tokenPrintingId)!;
    heldByToken.set(id, [...(heldByToken.get(id) ?? []), h]);
  }

  const rows: ExportRow[] = [];
  let skipped = 0;
  for (const h of held) {
    const name = names.get(h.tokenOracleId);
    const own = byToken.get(h.tokenOracleId) ?? [];
    if (!name || own.length === 0) { skipped++; continue; }
    const facts = new Map(own.map((p) => [p.scryfallId, p]));
    const catalog = [...own].sort((a, b) =>
      a.setCode.localeCompare(b.setCode) || a.collectorNumber.localeCompare(b.collectorNumber, "en", { numeric: true })
      || a.scryfallId.localeCompare(b.scryfallId))[0];
    const counts = new Map<string, number>();
    let left = h.total;
    const heldHere = (heldByToken.get(h.tokenOracleId) ?? []).filter((p) => facts.has(p.tokenPrintingId));
    for (const p of orderHeld(heldHere)) {
      const take = Math.min(p.quantity, left);
      if (take > 0) counts.set(p.tokenPrintingId, take);
      left -= take;
    }
    if (left > 0) {
      const pick = chooseTokenPrinting(null, heldHere, catalog.scryfallId, (id) => facts.get(id))?.tokenPrintingId ?? catalog.scryfallId;
      counts.set(pick, (counts.get(pick) ?? 0) + left);
    }
    for (const [id, quantity] of counts) {
      const p = facts.get(id)!;
      rows.push({ type: "Token", name, setCode: p.setCode, collectorNumber: p.collectorNumber, quantity, finish: "nonfoil", condition: null, scryfallId: id });
    }
  }
  rows.sort((a, b) => a.name.localeCompare(b.name) || (a.scryfallId ?? "").localeCompare(b.scryfallId ?? ""));
  return { rows, skipped };
}

/** The reader's effective token holdings as export rows, read whole (a few hundred rows at most). */
export async function loadTokenRows(userId: string): Promise<{ rows: ExportRow[]; skipped: number }> {
  const held = await heldTokenTotals(db, userId);
  if (held.length === 0) return { rows: [], skipped: 0 };
  const ids = held.map((h) => h.tokenOracleId);
  const [named, printings, effective] = await Promise.all([
    db.select({ oracleId: tokens.oracleId, name: tokens.name }).from(tokens).where(inArray(tokens.oracleId, ids)),
    db
      .select({
        scryfallId: tokenPrintings.scryfallId, tokenOracleId: tokenPrintings.tokenOracleId, setCode: tokenPrintings.setCode,
        collectorNumber: tokenPrintings.collectorNumber, imageUri: tokenPrintings.imageUri,
      })
      .from(tokenPrintings)
      .where(inArray(tokenPrintings.tokenOracleId, ids)),
    effectivePrintings(db, userId, { tokenIds: ids }),
  ]);
  return resolveTokenRows(held, new Map(named.map((n) => [n.oracleId, n.name])), printings, effective);
}
