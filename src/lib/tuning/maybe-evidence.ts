import { and, inArray, sql } from "drizzle-orm";

import { db } from "../../db";
import { cards } from "../../db/schema";
import { loadAvailability } from "../decks/availability-query";
import { priceOf, priceState } from "../decks/price";
import { loadPrices } from "../decks/price-query";
import { printedIn } from "../sets/printed-in-sql";
import type { Store } from "../stores/rows";
import { listedText } from "./card-facts";
import { MAYBE_TEXT_MAX, ownedCopyOffered } from "./limits";
import type { OwnedCandidate } from "./owned-candidates";

type Reader = Pick<typeof db, "select">;

/**
 * The deck's Maybeboard as Suggested changes reads it (prompt v23): the cards the player put there because they are
 * considering them for this deck. Every run weighs them, whether or not the request says so.
 *
 * WHAT QUALIFIES is what the validator would keep, so the model is never handed a card its choice of would be dropped:
 * commander-legal, inside the colour identity, not in the deck, not a basic land, a name no other card shares, printed in
 * a selected set, under the price cap, and on an owned-only run a card the player holds a copy of to offer.
 */
export type MaybeEvidenceArgs = {
  userId: string;
  deckId: string;
  /** The box's cards, newest first (`readMaybe`). */
  maybeIds: readonly string[];
  colorIdentity: readonly string[];
  inDeck: ReadonlySet<string>;
  limits: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };
  store: Store;
};

/** The box's cards the deck could legally take; apart so a test can render its SQL. */
export function maybeEvidenceQuery(q: Reader, args: Pick<MaybeEvidenceArgs, "maybeIds" | "colorIdentity" | "limits">) {
  return q
    .select({ oracleId: cards.oracleId, name: cards.name, typeLine: cards.typeLine, oracleText: cards.oracleText })
    .from(cards)
    .where(and(
      inArray(cards.oracleId, [...args.maybeIds]),
      sql`${cards}.commander_legal = true`,
      sql`${cards}.type_line !~ '\\yBasic\\y'`,
      sql`${cards}.color_identity <@ ${sql.param([...args.colorIdentity])}::text[]`,
      sql`${printedIn(sql`${cards}.oracle_id`, args.limits.sets)}`,
      sql`not exists (select 1 from ${cards} twin where twin.name = ${cards}.name and twin.oracle_id <> ${cards}.oracle_id)`,
    ));
}

/** In the box's own order. Past `MAYBE_TEXT_MAX` a card is listed by name and type alone, so a full box is still all read. */
export async function readMaybeEvidence(args: MaybeEvidenceArgs, read: Reader = db): Promise<OwnedCandidate[]> {
  const { limits } = args;
  const maybeIds = args.maybeIds.filter((id) => !args.inDeck.has(id));
  if (maybeIds.length === 0) return [];
  const [rows, availability, priced] = await Promise.all([
    maybeEvidenceQuery(read, { ...args, maybeIds }),
    limits.ownedOnly ? loadAvailability(args.userId, { oracleIds: maybeIds, excludeDeckId: args.deckId }) : null,
    limits.capCents === null ? null : loadPrices(maybeIds, [], [], args.store),
  ]);
  const byId = new Map(rows.map((r) => [r.oracleId, r]));
  return maybeIds.flatMap((id) => {
    const r = byId.get(id);
    if (!r) return [];
    if (availability) {
      const copies = availability.get(id);
      if (!copies || copies.owned <= 0 || !ownedCopyOffered(copies.free, limits)) return [];
    }
    const fact = priced?.prices.get(id);
    const cents = priced && fact ? priceOf(fact, priceState(fact, priced.newestAsOf)) : null;
    return cents !== null && limits.capCents !== null && cents > limits.capCents ? [] : [r];
  }).map((r, i) => ({ oracleId: r.oracleId, name: r.name, typeLine: r.typeLine, ...(i < MAYBE_TEXT_MAX ? listedText(r.oracleText) : {}) }));
}
