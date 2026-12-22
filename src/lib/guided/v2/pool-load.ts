import { and, arrayContained, eq, gt, inArray, notInArray, sql } from "drizzle-orm";

import { db } from "../../../db";
import { cardBracketFlags, cards, collectionItems, commanderSupportCards } from "../../../db/schema";
import { holdsCopy, type Availability } from "../../cards/availability";
import { loadAvailability } from "../../decks/availability-query";
import { oracleIdsPrintedIn } from "../../decks/fill-plan";
import { isHeldCopy, isSpareCopy } from "../../decks/held-copy";
import { cheapestNow, loadPrices } from "../../decks/price-query";
import type { PoolRow } from "../../precons/upgrade/inputs";
import { readGameChangers, readPool, readThemeCards } from "../../precons/upgrade/load";
import type { Store } from "../../stores/rows";
import type { WordsChip } from "../../words/rules";
import type { PoolMode } from "../constants";
import type { GuidedDeck } from "../inputs";
import { isOfTypes } from "../note-themes";
import { shapePool, type DraftPoolCard, type PoolInRow } from "./pool";

/**
 * Spare or held, for a pool card. `free` is read from the building deck's vantage, AFTER its own ask (`availability-query.ts`):
 * a card this deck already holds is covered at free >= 0, and short (a copy to get) only below it. Read as `isSpareCopy`'s
 * free > 0, the deck's own copy of every singleton reads as held, and Only cards I own drops the whole free fill.
 */
export function poolOwnership(a: Availability | undefined, inThisDeck: boolean, pullable: ReadonlySet<string> = new Set()): { spare: boolean; held: boolean } {
  // A held copy every holder of which is a deck the player selected to take cards from is theirs to move: free, like a spare (Hugh, 2026-12-22).
  // A commander or a locked card can never be pulled, so a deck holding one that way keeps it a buy.
  if (a && pullable.size > 0 && a.owned > 0) {
    const holders = a.claims.filter(holdsCopy);
    const short = inThisDeck ? a.free < 0 : isHeldCopy(a);
    if (short && holders.length > 0 && holders.every((c) => pullable.has(c.id) && !c.commander && c.locked !== true)) return { spare: true, held: false };
  }
  if (!inThisDeck) return { spare: isSpareCopy(a), held: isHeldCopy(a) };
  const owns = a !== undefined && a.owned > 0;
  return { spare: owns && a.free >= 0, held: owns && a.free < 0 };
}

/**
 * Copies of a card the selected decks hold that the build counted free: only when `poolOwnership`'s pull arm applies (every holder a
 * selected deck, none as commander or locked), and then the copies those holders hold. Zero otherwise.
 */
export function pulledCopies(a: Availability | undefined, pullable: ReadonlySet<string>): number {
  if (!a || pullable.size === 0 || a.owned <= 0) return 0;
  const holders = a.claims.filter(holdsCopy);
  if (holders.length === 0 || !holders.every((c) => pullable.has(c.id) && !c.commander && c.locked !== true)) return 0;
  // A sleeved deck holds its whole ask; a brew only what it was given. Never more than the player owns.
  return Math.min(a.owned, holders.reduce((n, c) => n + (c.mature ? c.quantity : (c.granted ?? 0)), 0));
}

/**
 * Owned cards read past the commander's index at most. Held copies (every copy in another deck) are read too and only dropped
 * by `shapePool` after the availability read, so the cap is wide enough for a collection spread across many decks; `shapePool`
 * keeps `DRAFT_POOL_MAX` of everything.
 */
export const OWNED_READ_MAX = 1500;

/**
 * The player's own cards on the commanders' identity that the index left out: the free cards a deck from their collection is
 * made of (the index lists what decks of this commander play, which a collection only partly holds). Most played first.
 */
async function readOwnedCards(userId: string, commanderIds: readonly string[], held: readonly string[], identity: readonly string[], noGc: boolean, have: readonly PoolRow[]): Promise<PoolRow[]> {
  const rows = await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, gameChanger: cards.gameChanger, inclusion: sql<number | null>`max(${commanderSupportCards.inclusion})`,
    fastMana: sql<boolean>`coalesce(${cards.gameChanger}, false) and ${cards.gameChangerCategory} is not distinct from 'fastmana'`,
  }).from(cards)
    .leftJoin(commanderSupportCards, and(eq(commanderSupportCards.oracleId, cards.oracleId), inArray(commanderSupportCards.commanderOracleId, [...commanderIds])))
    .where(and(
      eq(cards.commanderLegal, true),
      identity.length > 0 ? arrayContained(cards.colorIdentity, [...identity]) : sql`${cards.colorIdentity} = '{}'`,
      // The deck's cards and every card already read are left out in SQL, so the row cap is spent on cards the index skips.
      notInArray(cards.oracleId, [...new Set([...held, ...have.map((r) => r.oracleId)])]),
      noGc ? sql`${cards.gameChanger} is not true` : undefined,
      sql`split_part(${cards.typeLine}, ' // ', 1) !~ '\\yBasic\\y'`,
      inArray(cards.oracleId, db.select({ id: collectionItems.oracleId }).from(collectionItems).where(and(eq(collectionItems.userId, userId), gt(collectionItems.quantity, 0)))),
    ))
    .groupBy(cards.oracleId)
    .orderBy(sql`max(${commanderSupportCards.inclusion}) desc nulls last`, sql`${cards.edhrecRank} asc nulls last`, cards.name)
    .limit(OWNED_READ_MAX);
  return rows.map((r) => ({ ...r, gameChanger: r.gameChanger === true, theme: false }));
}

/**
 * The v2 draft pool's reads (plan phase 2b). SERVER-ONLY. The candidates are the deck as the free fill left it, the commander's
 * index (its support list), the player's own cards on the identity that the index leaves out (`readOwnedCards`), the Game Changers the bracket may hold, the cards of a theme the words name, and every Keep chip's card,
 * then each is priced at the reader's store and marked spare, held or a buy from the building deck's vantage (`excludeDeckId`).
 * `shapePool` decides what of it the draft may use.
 */
export async function loadDraftPool(userId: string, deckId: string, deck: GuidedDeck, opts: {
  bracket: 1 | 2 | 3 | 4 | 5;
  mode: PoolMode;
  chips: readonly WordsChip[];
  themeTypes: readonly string[];
  store: Store;
  /** Deck cards that stay whatever the draft says (`shapePool`'s `pinned`). */
  pinned: ReadonlySet<string>;
  /** The nonland cap (`PoolRules.poolMax`). */
  poolMax?: number;
  /** The decks the player selected to take cards from: a copy only they hold counts free (`poolOwnership`). */
  pullDecks?: readonly string[];
  /** Budget's per-card cap (`budgetCardCap`); absent outside Budget. */
  cardCapCents?: number;
}): Promise<DraftPoolCard[]> {
  const deckIds = deck.lines.filter((l) => !l.isCommander).map((l) => l.oracleId);
  const held = [...deck.commanderIds, ...deckIds];
  const identity = [...new Set(deck.lines.filter((l) => l.isCommander).flatMap((l) => l.colorIdentity))];
  const noGc = opts.bracket < 3;
  const index = await readPool(deck.commanderIds, held, noGc);
  const gcs = noGc ? [] : await readGameChangers(deck.commanderIds, held, identity, index);
  const themed = opts.themeTypes.length > 0
    ? await readThemeCards(deck.commanderIds, held, identity, opts.themeTypes, noGc, [...index, ...gcs], opts.mode === "owned" ? userId : null)
    : [];
  const owned = await readOwnedCards(userId, deck.commanderIds, held, identity, noGc, [...index, ...gcs, ...themed]);
  const poolRows: PoolRow[] = [...index, ...gcs, ...themed, ...owned];
  const themeSet = new Set(poolRows.filter((r) => r.theme || isOfTypes(r, opts.themeTypes)).map((r) => r.oracleId));

  // A Keep chip's card the index left out is read on its own: the player named it, so it is in the pool whatever EDHREC says.
  const keepIds = opts.chips.flatMap((c) => (c.rule.kind === "keep" ? [c.rule.oracleId] : []));
  const have = new Set([...held, ...poolRows.map((r) => r.oracleId)]);
  const missing = keepIds.filter((id) => !have.has(id));
  const ids = [...new Set([...deckIds, ...poolRows.map((r) => r.oracleId), ...missing])];
  const facts = ids.length === 0 ? [] : await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, cmc: cards.cmc, gameChanger: cards.gameChanger, gameChangerCategory: cards.gameChangerCategory, edhrecRank: cards.edhrecRank,
  }).from(cards).where(and(inArray(cards.oracleId, ids), eq(cards.commanderLegal, true)));
  const factOf = new Map(facts.map((f) => [f.oracleId, f]));

  const setsChip = opts.chips.find((c) => c.rule.kind === "sets")?.rule;
  const [seen, prices, inSets, flagRows] = await Promise.all([
    loadAvailability(userId, { oracleIds: ids, excludeDeckId: deckId }),
    loadPrices(ids, [], [], opts.store),
    setsChip && setsChip.kind === "sets" ? oracleIdsPrintedIn(ids, setsChip.setCodes) : Promise.resolve(null),
    // The bracket's card flags the profile reads (`profile/load.ts`): mass land denial and extra turns, by the same table, so
    // the draft keeps the bracket the deck's own read will judge it by.
    ids.length === 0 ? Promise.resolve([]) : db
      .select({ oracleId: cardBracketFlags.oracleId, landDenial: cardBracketFlags.massLandDenial, extraTurn: cardBracketFlags.extraTurn })
      .from(cardBracketFlags)
      .where(and(inArray(cardBracketFlags.oracleId, ids), sql`(${cardBracketFlags.massLandDenial} or ${cardBracketFlags.extraTurn})`)),
  ]);
  const flagOf = new Map(flagRows.map((f) => [f.oracleId, f]));

  const inDeck = new Set(deckIds);
  const pullable = new Set(opts.pullDecks ?? []);
  // The index reads leave the deck's own cards out, so their inclusion is read here: ranked by it like any card, not last.
  const deckInclusion = deckIds.length === 0 ? [] : await db
    .select({ oracleId: commanderSupportCards.oracleId, inclusion: sql<number | null>`max(${commanderSupportCards.inclusion})` })
    .from(commanderSupportCards)
    .where(and(inArray(commanderSupportCards.commanderOracleId, deck.commanderIds), inArray(commanderSupportCards.oracleId, deckIds)))
    .groupBy(commanderSupportCards.oracleId);
  const inclusion = new Map([...deckInclusion, ...poolRows].map((r) => [r.oracleId, r.inclusion] as const));
  const rows: PoolInRow[] = ids.flatMap((id) => {
    const f = factOf.get(id);
    if (!f) return [];
    const a = seen.get(id);
    return [{
      oracleId: id, name: f.name, manaCost: f.manaCost, typeLine: f.typeLine, oracleText: f.oracleText, keywords: f.keywords, cmc: f.cmc,
      inclusion: inclusion.get(id) ?? null, gameChanger: f.gameChanger === true, fastMana: f.gameChanger === true && f.gameChangerCategory === "fastmana",
      theme: themeSet.has(id) || (inDeck.has(id) && isOfTypes(f, opts.themeTypes)), inDeck: inDeck.has(id), ...poolOwnership(a, inDeck.has(id), pullable), cents: cheapestNow(prices, id), edhrecRank: f.edhrecRank,
      landDenial: flagOf.get(id)?.landDenial === true, extraTurn: flagOf.get(id)?.extraTurn === true,
    }];
  });
  return shapePool(rows, { mode: opts.mode, bracket: opts.bracket, chips: opts.chips, inSets, pinned: opts.pinned, poolMax: opts.poolMax, cardCapCents: opts.cardCapCents });
}

/** The bracket marks of cards outside the pool (the commanders, the mana base's lands, the free top-up), read as the pool's are. */
export type ReachFlags = { name: string; gameChanger: boolean; fastMana: boolean; extraTurn: boolean };

export async function loadReachFlags(ids: readonly string[]): Promise<Map<string, ReachFlags>> {
  if (ids.length === 0) return new Map();
  const [facts, flags] = await Promise.all([
    db.select({ oracleId: cards.oracleId, name: cards.name, gameChanger: cards.gameChanger, gameChangerCategory: cards.gameChangerCategory })
      .from(cards).where(inArray(cards.oracleId, [...ids])),
    db.select({ oracleId: cardBracketFlags.oracleId, extraTurn: cardBracketFlags.extraTurn })
      .from(cardBracketFlags).where(and(inArray(cardBracketFlags.oracleId, [...ids]), eq(cardBracketFlags.extraTurn, true))),
  ]);
  const turns = new Set(flags.map((f) => f.oracleId));
  return new Map(facts.map((f) => [f.oracleId, {
    name: f.name, gameChanger: f.gameChanger === true, fastMana: f.gameChanger === true && f.gameChangerCategory === "fastmana", extraTurn: turns.has(f.oracleId),
  }]));
}
