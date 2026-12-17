import { and, arrayContained, desc, eq, inArray, notInArray, sql } from "drizzle-orm";

import { db } from "../../../db";
import { cards, collectionItems, commanderSupportCards, preconCards, precons } from "../../../db/schema";
import { cheapestNow, loadPrices } from "../../decks/price-query";
import type { Store } from "../../stores/rows";
import { loadSupportMeta } from "../../edhrec/support-read";
import { loadPreconOverview } from "../overview-read";
import { POOL_READ_MAX, THEME_READ_MAX } from "./constants";
import type { BracketTarget } from "./hold";
import type { OverviewPlan } from "./detect";
import {
  alternateCommander, assembleDeck, assemblePool, mergeLines, optionFor, overviewPlans, withCommanders,
  type CommanderOption, type DeckLine, type PoolRow,
} from "./inputs";

/**
 * Upgrade this precon's reads, in two steps. SERVER-ONLY: it imports the database. Nothing here is the reader's: a precon is
 * the catalog's, so there is no `userId`. Both are model-free.
 *
 * `loadUpgradeBase`: the cheap read the panel needs: the deck's lines, the ways to lead it (the face commander(s), and the
 * Overview's alternate when the box has one the deck can back), each with the index's tags and prose, and the Overview's plans.
 * `loadUpgradeFor`: what one press needs on top, for the commander picked: the deck read with that commander, the candidate
 * pool from THAT commander's own list, and every price.
 */

export type UpgradeBase = {
  fileName: string;
  /** The catalog precon's name, never a player-typed one: it reaches a prompt. */
  deckName: string;
  /** Every card of the list, one line per card, with the box's own commander(s) flagged. */
  lines: DeckLine[];
  /** The face option first, then the alternate when the box has one. Not yet filtered by what the deck can back (`run.ts`). */
  options: CommanderOption[];
  overview: OverviewPlan[];
};

export type UpgradeLoad = {
  fileName: string;
  deckName: string;
  option: CommanderOption;
  /** The box's own commander, when the press leads with the alternate (it is one of the 99 then). */
  formerCommander: string | null;
  commanderIds: string[];
  deck: ReturnType<typeof assembleDeck>;
  pool: ReturnType<typeof assemblePool>;
};

export async function loadUpgradeBase(fileName: string): Promise<UpgradeBase | null> {
  const [precon] = await db.select({ name: precons.name }).from(precons).where(eq(precons.fileName, fileName)).limit(1);
  if (!precon) return null;

  const rows: DeckLine[] = await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, cmc: cards.cmc, commanderLegal: cards.commanderLegal, colorIdentity: cards.colorIdentity, quantity: preconCards.quantity, isCommander: preconCards.isCommander,
  }).from(preconCards).innerJoin(cards, eq(cards.oracleId, preconCards.oracleId))
    .where(eq(preconCards.fileName, fileName)).orderBy(preconCards.position);
  const lines = mergeLines(rows);
  const face = lines.filter((l) => l.isCommander).map((l) => l.oracleId);
  if (face.length === 0) return null;

  const overview = await loadPreconOverview(fileName).catch(() => null);
  const alt = alternateCommander(overview?.content ?? null, lines);
  const meta = await loadSupportMeta(alt ? [...face, alt.oracleId] : face);
  return {
    fileName, deckName: precon.name, lines,
    options: [optionFor(lines, face, true, meta), ...(alt ? [optionFor(lines, [alt.oracleId], false, meta)] : [])],
    overview: overviewPlans(overview?.content ?? null),
  };
}

/**
 * `bracket` is the player's pick: below 3 no game changer is offered, as none could be kept; at 3 or 4 the affordable ones in the lead's colors are added whatever their inclusion, so the run can land the bracket (`hold.ts`).
 * `store` is the reader's (store choice): the run's budget and every add's stored price are that store's.
 */
export async function loadUpgradeFor(base: UpgradeBase, option: CommanderOption, bracket: BracketTarget, store: Store): Promise<UpgradeLoad> {
  const lines = withCommanders(base.lines, option.commanderIds);
  const deckIds = new Set(lines.map((l) => l.oracleId));
  const identity = [...new Set(lines.filter((l) => option.commanderIds.includes(l.oracleId)).flatMap((l) => l.colorIdentity))];
  const poolRows = await readPool(option.commanderIds, [...deckIds], bracket < 3);
  if (bracket >= 3) poolRows.push(...(await readGameChangers(option.commanderIds, [...deckIds], identity, poolRows)));
  const ids = [...deckIds, ...poolRows.map((r) => r.oracleId)];
  const read = await loadPrices(ids, [], [], store);
  const cents = new Map(ids.map((id) => [id, cheapestNow(read, id)] as const));
  const face = base.options[0];
  return {
    fileName: base.fileName, deckName: base.deckName, option,
    formerCommander: option.isFace ? null : face.cards.map((c) => c.name).join(" + "),
    commanderIds: option.commanderIds,
    deck: assembleDeck(lines, cents),
    pool: assemblePool(poolRows, cents, deckIds),
  };
}

/** The commanders' most-included cards that the deck does not hold, one row per card at its highest inclusion across a partnered pair. */
export async function readPool(commanderIds: string[], deckIds: string[], noGameChangers: boolean): Promise<PoolRow[]> {
  const rows = await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, inclusion: commanderSupportCards.inclusion, gameChanger: cards.gameChanger,
    fastMana: sql<boolean>`coalesce(${cards.gameChanger}, false) and ${cards.gameChangerCategory} is not distinct from 'fastmana'`,
  }).from(commanderSupportCards).innerJoin(cards, eq(cards.oracleId, commanderSupportCards.oracleId))
    .where(and(inArray(commanderSupportCards.commanderOracleId, commanderIds), notInArray(commanderSupportCards.oracleId, deckIds), noGameChangers ? sql`${cards.gameChanger} is not true` : undefined))
    .orderBy(sql`${commanderSupportCards.inclusion} desc nulls last`, desc(cards.name))
    .limit(POOL_READ_MAX * commanderIds.length);
  const best = new Map<string, PoolRow>();
  for (const r of rows) {
    const seen = best.get(r.oracleId);
    if (!seen || (r.inclusion ?? -1) > (seen.inclusion ?? -1)) best.set(r.oracleId, r);
  }
  return [...best.values()].sort((a, b) => (b.inclusion ?? -1) - (a.inclusion ?? -1)).slice(0, POOL_READ_MAX);
}

/**
 * The game changers a commander of these colors can play and the deck does not hold, whatever EDHREC lists for it, with the
 * commander's own inclusion where it has one. The Game Changers list is short by design (tens of cards), so none is cut here: the price cap and
 * `GC_BLOCK_MAX` apply in `poolForPrompt`, and the ones the support list already gave are skipped.
 */
export async function readGameChangers(commanderIds: string[], deckIds: string[], identity: string[], have: readonly PoolRow[]): Promise<PoolRow[]> {
  const rows = await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, inclusion: sql<number | null>`max(${commanderSupportCards.inclusion})`,
    fastMana: sql<boolean>`coalesce(${cards.gameChanger}, false) and ${cards.gameChangerCategory} is not distinct from 'fastmana'`,
  }).from(cards)
    .leftJoin(commanderSupportCards, and(eq(commanderSupportCards.oracleId, cards.oracleId), inArray(commanderSupportCards.commanderOracleId, commanderIds)))
    .where(and(eq(cards.gameChanger, true), eq(cards.commanderLegal, true), identity.length > 0 ? arrayContained(cards.colorIdentity, identity) : sql`${cards.colorIdentity} = '{}'`, notInArray(cards.oracleId, deckIds)))
    .groupBy(cards.oracleId)
    .orderBy(sql`max(${commanderSupportCards.inclusion}) desc nulls last`, desc(cards.name))
  const seen = new Set(have.map((r) => r.oracleId));
  return rows.filter((r) => !seen.has(r.oracleId)).map((r) => ({ ...r, gameChanger: true }));
}

/**
 * Creatures of the named types a commander of these colors can play and the deck does not hold, whatever EDHREC lists for it
 * (guided build: a theme the player's note names). `types` are catalog names from `note-themes.ts`, matched as whole words in
 * the front face's subtypes; a Changeling is every type and is skipped here (its rows come through the support list). Ranked by the
 * commander's own inclusion, then name; the price cap and `THEME_BLOCK_MAX` apply in `poolForPrompt`, and a card the pool already
 * holds is skipped. `ownedBy` restricts to that player's collection. At most `THEME_READ_MAX` rows are read.
 */
export async function readThemeCards(commanderIds: string[], deckIds: string[], identity: string[], types: readonly string[], noGameChangers: boolean, have: readonly PoolRow[], ownedBy: string | null = null): Promise<PoolRow[]> {
  if (types.length === 0) return [];
  const escape = (t: string) => t.replace(/[^A-Za-z' -]/g, "");
  const named = sql.join(types.map((t) => sql`split_part(${cards.typeLine}, ' // ', 1) ~ ${`—.*\\y${escape(t)}\\y`}`), sql` or `);
  const rows = await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, gameChanger: cards.gameChanger, inclusion: sql<number | null>`max(${commanderSupportCards.inclusion})`,
    fastMana: sql<boolean>`coalesce(${cards.gameChanger}, false) and ${cards.gameChangerCategory} is not distinct from 'fastmana'`,
  }).from(cards)
    .leftJoin(commanderSupportCards, and(eq(commanderSupportCards.oracleId, cards.oracleId), inArray(commanderSupportCards.commanderOracleId, commanderIds)))
    .where(and(
      eq(cards.commanderLegal, true), sql`split_part(${cards.typeLine}, ' // ', 1) ~ '^[^—]*(Creature|Kindred)'`, sql`(${named})`,
      identity.length > 0 ? arrayContained(cards.colorIdentity, identity) : sql`${cards.colorIdentity} = '{}'`,
      notInArray(cards.oracleId, deckIds), noGameChangers ? sql`${cards.gameChanger} is not true` : undefined,
      // Owned mode: only cards the player owns, in SQL, so the row cap below never spends its slots on cards they cannot use.
      ownedBy ? inArray(cards.oracleId, db.select({ id: collectionItems.oracleId }).from(collectionItems).where(eq(collectionItems.userId, ownedBy))) : undefined,
    ))
    .groupBy(cards.oracleId)
    .orderBy(sql`max(${commanderSupportCards.inclusion}) desc nulls last`, cards.name)
    .limit(THEME_READ_MAX);
  const seen = new Set(have.map((r) => r.oracleId));
  return rows.filter((r) => !seen.has(r.oracleId)).map((r) => ({ ...r, gameChanger: r.gameChanger === true, theme: true }));
}
