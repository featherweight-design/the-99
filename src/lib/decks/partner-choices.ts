// The partners the pre-filled New deck screen offers: the player's own first, then every other legal one to buy (Hugh,
// 2026-12-21: a new deck may want a commander the player has yet to buy). SERVER-ONLY. Reads only.
//
// Both groups pass `canPair`, the rule `createDeck` checks. A Background is not offered, as in New deck's own picker.

import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import { cards, collectionItems } from "../../db/schema";
import { captureServerError } from "../sentry/capture";
import { ownedCardsWhere } from "../collection/owned-cards";
import { partnerSources } from "../commander-change/partner-add";
import type { Availability } from "../cards/availability";
import { readerStoreForPage } from "../stores/preference";
import { loadAvailability } from "./availability-query";
import { isHeldCopy } from "./held-copy";
import { pairablePartners, partnerAbility, type PartnerAbility } from "./partner";
import type { PriceFact } from "./price";
import { loadPrices } from "./price-query";
import { colorIdentityMask, listOwnedLegalCommanders, poolCountFromMaskTally, type OwnedLegalCommander } from "./read";

/** A partner the player owns. `held` is its claims when other decks list every copy (`held-copies.md` H8), else null. */
export type PartnerOwned = OwnedLegalCommander & { held: Availability | null };

/** A partner the player does not own. `price` is null when the store lists none: the tag then reads `buy` alone. */
export type PartnerToBuy = OwnedLegalCommander & { price: PriceFact | null };

export type PartnerChoices = {
  ability: PartnerAbility;
  /** The player's own, A to Z. */
  yours: PartnerOwned[];
  /** The rest of the catalog's, the pair most decks run first. */
  toBuy: PartnerToBuy[];
  newestAsOf: Date | null;
};

type Primary = { oracleId: string; name: string; typeLine: string; oracleText: string | null };

/** Null when the commander cannot pair, or nothing legal pairs with it. `primary.name` is the oracle name. */
export async function loadPartnerChoices(userId: string, primary: Primary): Promise<PartnerChoices | null> {
  const ability = partnerAbility(primary.oracleText, primary.typeLine);
  if (ability === null) return null;
  const [mine, sources, tally] = await Promise.all([
    listOwnedLegalCommanders(userId),
    partnerSources({ ...primary, manaCost: null, layout: null }, new Set()),
    db.select({ identity: cards.colorIdentity, n: sql<number>`count(distinct ${cards.oracleId})::int` })
      .from(collectionItems).innerJoin(cards, eq(collectionItems.oracleId, cards.oracleId))
      .where(ownedCardsWhere(userId, { commanderLegalOnly: true })).groupBy(cards.colorIdentity),
  ]);
  const owned = new Set(mine.map((c) => c.oracleId));
  const decksOf = new Map(sources.map((s) => [s.ids[1], s.deckCount]));
  const buyIds = [...decksOf.keys()].filter((id) => !owned.has(id));

  const masks = new Map<number, number>();
  for (const t of tally) masks.set(colorIdentityMask(t.identity), (masks.get(colorIdentityMask(t.identity)) ?? 0) + t.n);

  const pairs = pairablePartners(primary, mine);
  // Claims that cannot be read cost the marks, never the partners.
  const claimsRead = pairs.length === 0 ? null : loadAvailability(userId, { oracleIds: pairs.map((c) => c.oracleId) })
    .catch((err: unknown) => { captureServerError("deck.partner-claims", err); return null; });

  const [facts, prices] = buyIds.length === 0 ? [[], null] : await Promise.all([
    db.select({
      oracleId: cards.oracleId, name: cards.name, colorIdentity: cards.colorIdentity, imageUri: cards.imageUri,
      oracleText: cards.oracleText, typeLine: cards.typeLine,
    }).from(cards).where(and(inArray(cards.oracleId, buyIds), eq(cards.commanderLegal, true))),
    // A price that cannot be read costs the figure, never the partner.
    readerStoreForPage(userId).then((store) => loadPrices(buyIds, [], [], store))
      .catch((err: unknown) => { captureServerError("deck.partner-prices", err); return null; }),
  ]);
  const toBuy = pairablePartners(primary, facts)
    .map((f): PartnerToBuy => ({ ...f, poolCount: poolCountFromMaskTally(masks, colorIdentityMask(f.colorIdentity)), price: prices?.prices.get(f.oracleId) ?? null }))
    .sort((a, b) => (decksOf.get(b.oracleId) ?? 0) - (decksOf.get(a.oracleId) ?? 0) || a.name.localeCompare(b.name, "en"));
  const claims = await claimsRead;
  const yours = pairs.map((c): PartnerOwned => {
    const claim = claims?.get(c.oracleId);
    return { ...c, held: claim && isHeldCopy(claim) ? claim : null };
  });
  return yours.length + toBuy.length === 0 ? null : { ability, yours, toBuy, newestAsOf: prices?.newestAsOf ?? null };
}
