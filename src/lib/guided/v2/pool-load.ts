import { and, eq, inArray, sql } from "drizzle-orm";

import { db } from "../../../db";
import { cards, commanderSupportCards } from "../../../db/schema";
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
 * The v2 draft pool's reads (plan phase 2b). SERVER-ONLY. The candidates are the deck as the free fill left it, the commander's
 * index (its support list), the Game Changers the bracket may hold, the cards of a theme the words name, and every Keep chip's card,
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
  const poolRows: PoolRow[] = [...index, ...gcs, ...themed];
  const themeSet = new Set(poolRows.filter((r) => r.theme || isOfTypes(r, opts.themeTypes)).map((r) => r.oracleId));

  // A Keep chip's card the index left out is read on its own: the player named it, so it is in the pool whatever EDHREC says.
  const keepIds = opts.chips.flatMap((c) => (c.rule.kind === "keep" ? [c.rule.oracleId] : []));
  const have = new Set([...held, ...poolRows.map((r) => r.oracleId)]);
  const missing = keepIds.filter((id) => !have.has(id));
  const ids = [...new Set([...deckIds, ...poolRows.map((r) => r.oracleId), ...missing])];
  const facts = ids.length === 0 ? [] : await db.select({
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, cmc: cards.cmc, gameChanger: cards.gameChanger, gameChangerCategory: cards.gameChangerCategory,
  }).from(cards).where(and(inArray(cards.oracleId, ids), eq(cards.commanderLegal, true)));
  const factOf = new Map(facts.map((f) => [f.oracleId, f]));

  const setsChip = opts.chips.find((c) => c.rule.kind === "sets")?.rule;
  const [seen, prices, inSets] = await Promise.all([
    loadAvailability(userId, { oracleIds: ids, excludeDeckId: deckId }),
    loadPrices(ids, [], [], opts.store),
    setsChip && setsChip.kind === "sets" ? oracleIdsPrintedIn(ids, setsChip.setCodes) : Promise.resolve(null),
  ]);

  const inDeck = new Set(deckIds);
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
      theme: themeSet.has(id) || (inDeck.has(id) && isOfTypes(f, opts.themeTypes)), inDeck: inDeck.has(id), spare: isSpareCopy(a), held: isHeldCopy(a), cents: cheapestNow(prices, id),
    }];
  });
  return shapePool(rows, { mode: opts.mode, bracket: opts.bracket, chips: opts.chips, inSets, pinned: opts.pinned });
}
