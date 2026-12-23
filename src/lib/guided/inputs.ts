import { and, eq, inArray } from "drizzle-orm";

import { db } from "../../db";
import { cards, deckCards, decks } from "../../db/schema";
import { withOwnedCardArt } from "../collection/owned-printings";
import { readOwnedOracleIds } from "../decks/tuning-read";
import { loadAvailability } from "../decks/availability-query";
import { isSpareCopy } from "../decks/held-copy";
import { cheapestNow, loadPrices } from "../decks/price-query";
import type { Store } from "../stores/rows";
import { loadSupportMeta } from "../edhrec/support-read";
import type { DeckLine, PoolRow } from "../precons/upgrade/inputs";
import { strategiesCopy } from "../copy/strategies";
import { assembleDeck, assemblePool, mergeLines } from "../precons/upgrade/inputs";
import type { BracketTarget } from "../precons/upgrade/hold";
import { readGameChangers, readPool, readThemeCards } from "../precons/upgrade/load";
import { creatureTheme, detectStrategies, knownBlurb, type Strategy } from "../precons/upgrade/detect";
import type { PoolMode } from "./constants";
import { isOfTypes } from "./note-themes";
import { reportSurvived } from "../sentry/survived";

/**
 * Guided build's reads (model-free). SERVER-ONLY. The deck is the player's own, read live: the free fill the build just placed, with
 * the commander(s) from the deck row. The deck's name never reaches a prompt (it is player-typed): the commanders' names stand in.
 */

export type GuidedDeck = {
  deckName: string;
  commanderIds: string[];
  lines: DeckLine[];
};

export async function loadGuidedDeck(userId: string, deckId: string): Promise<GuidedDeck | null> {
  const [deck] = await db.select({ commander: decks.commanderOracleId, partner: decks.partnerOracleId })
    .from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId))).limit(1);
  if (!deck) return null;
  const commanderIds = [...new Set([deck.commander, ...(deck.partner ? [deck.partner] : [])])];
  const cols = {
    oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText,
    keywords: cards.keywords, cmc: cards.cmc, commanderLegal: cards.commanderLegal, colorIdentity: cards.colorIdentity,
  };
  const body = await db.select({ ...cols, quantity: deckCards.quantity }).from(deckCards)
    .innerJoin(cards, eq(cards.oracleId, deckCards.oracleId)).where(eq(deckCards.deckId, deckId));
  const heads = await db.select(cols).from(cards).where(inArray(cards.oracleId, commanderIds));
  const lines = mergeLines([
    ...heads.map((c): DeckLine => ({ ...c, quantity: 1, isCommander: true })),
    ...body.filter((c) => !commanderIds.includes(c.oracleId)).map((c): DeckLine => ({ ...c, isCommander: false })),
  ]);
  if (heads.length !== commanderIds.length) return null;
  return { deckName: heads.map((h) => h.name).join(" + "), commanderIds, lines };
}

/** The commanders' own rows, for the commander read before the deck exists. Commander-legal catalog cards only. */
export async function loadCommanderHeads(commanderIds: readonly string[]): Promise<{ oracleId: string; name: string; manaCost: string | null; typeLine: string; oracleText: string | null }[]> {
  if (commanderIds.length === 0) return [];
  const rows = await db.select({ oracleId: cards.oracleId, name: cards.name, manaCost: cards.manaCost, typeLine: cards.typeLine, oracleText: cards.oracleText, legal: cards.commanderLegal })
    .from(cards).where(inArray(cards.oracleId, [...commanderIds]));
  // In the order asked: the lead commander first, as the deck lists it.
  return commanderIds.flatMap((id) => rows.filter((r) => r.oracleId === id && r.legal).map(({ legal: _l, ...r }) => r));
}

/**
 * The commander's art crop for How it works (addendum-guided-wait A1): the printing the player owns in their Collection
 * (`withOwnedCardArt`), else the catalog's (`cards.artCropUri`); null with none. The sheet runs before the deck exists, so there
 * is no deck printing to follow. Hugh, 2026-12-21: the catalog crop showed a printing he does not own.
 */
export async function loadCommanderArt(userId: string, commanderId: string): Promise<string | null> {
  const [row] = await db.select({ art: cards.artCropUri, image: cards.imageUri }).from(cards).where(eq(cards.oracleId, commanderId)).limit(1);
  if (!row) return null;
  const [drawn] = await withOwnedCardArt(userId, [{ oracleId: commanderId, imageUri: row.image, artCropUri: row.art }]);
  return drawn?.artCropUri ?? row.art ?? null;
}

export type GuidedStrategy = Strategy & { backing: { oracleId: string; name: string }[] };

/**
 * The strategies the commander's themes back with cards the player can put in the deck: the cards the deck holds plus the cards they
 * own from the commander's index (what an owned-only run adds from). ONE function for the sheet (before the deck exists: `lines` is the
 * commander alone) and for `beginGuided` (the free fill as placed). The start's facts are a superset of the sheet's (the fill's cards
 * plus the owned index cards the fill left out), so a strategy the sheet offers is backed at the start too; only the three-strategy cap
 * can drop one there, and the start then refuses it as not offered.
 * Empty means no run is offered (READINESS Y3).
 */
export async function guidedStrategies(userId: string, commanderIds: string[], lines: readonly DeckLine[]): Promise<GuidedStrategy[]> {
  const meta = await loadSupportMeta(commanderIds);
  const tags = commanderIds.flatMap((id) => meta.get(id)?.tags ?? []);
  // No themes means no strategy can be backed (and an id that is no indexed commander): skip the pool and ownership reads.
  if (tags.length === 0) return [];
  const held = new Set([...commanderIds, ...lines.map((l) => l.oracleId)]);
  const index = await readPool(commanderIds, [...held], false);
  const owned = await readOwnedOracleIds(userId, index.map((r) => r.oracleId));
  const facts = [
    ...assembleDeck(lines, new Map()).facts,
    ...index.filter((r) => owned.has(r.oracleId)).map((r) => ({ oracleId: r.oracleId, name: r.name, typeLine: r.typeLine, oracleText: r.oracleText, isCommander: false })),
  ];
  const names = new Map(facts.map((f) => [f.oracleId, f.name] as const));
  return detectStrategies({ tags, deck: facts, overview: [] })
    .map((s) => ({ ...s, backing: s.backingIds.map((id) => ({ oracleId: id, name: names.get(id) ?? "" })) }));
}

/** A theme a run may build toward: an offered strategy, or one `commanderThemes` found. */
export type BuildTheme = { key: string; label: string; blurb: string };
/** More theme keys than this in one ask are junk: the sheet keeps three. */
const THEME_KEYS_MAX = 8;

/**
 * The commander's own themes among these keys, whatever the player owns: a theme they answered in Help me choose is one the commander's
 * EDHREC tags list, or a creature type the commander is (the two ways Help me choose matches one). `guidedStrategies` offers only the
 * three best backed. The label and the sentence are ours, never the client's; a key that is neither is left out.
 */
export async function commanderThemes(commanderIds: string[], lines: readonly DeckLine[], keys: readonly unknown[]): Promise<BuildTheme[]> {
  const asked = [...new Set(keys.filter((k): k is string => typeof k === "string"))].slice(0, THEME_KEYS_MAX);
  if (asked.length === 0) return [];
  const meta = await loadSupportMeta(commanderIds);
  const tags = new Map(commanderIds.flatMap((id) => meta.get(id)?.tags ?? []).map((t) => [t.slug, t] as const));
  const heads = lines.filter((l) => l.isCommander);
  return asked.flatMap((key): BuildTheme[] => {
    const tag = tags.get(key);
    if (tag) return [{ key, label: tag.label, blurb: knownBlurb(key) ?? strategiesCopy.other(tag.label) }];
    const type = creatureTheme(key, heads);
    return type ? [{ key, ...type }] : [];
  });
}

/**
 * The pool the run adds from, and the prices of the deck. `owned`: index rows the player owns; `cap` and `budget`: the index's own rows
 * (the per-card cap is `poolForPrompt`'s; a budget is enforced on the answer's total, `validateUpgrade`).
 */
/** `store` is the reader's store (store preference): the pool and the deck are priced there, the budget with them. */
export async function loadGuidedPool(userId: string, deckId: string, deck: GuidedDeck, bracket: BracketTarget, mode: PoolMode, store: Store, themeTypes: readonly string[] = []) {
  const deckIds = new Set(deck.lines.map((l) => l.oracleId));
  const identity = [...new Set(deck.lines.filter((l) => l.isCommander).flatMap((l) => l.colorIdentity))];
  let rows: PoolRow[] = await readPool(deck.commanderIds, [...deckIds], bracket < 3);
  if (bracket >= 3) rows.push(...(await readGameChangers(deck.commanderIds, [...deckIds], identity, rows)));
  // A theme the player's note names: the support list's own cards of that type are marked, and the catalog's other cards of it
  // (legal, in the commander's colors, not in the deck) join. Both pass through the same owned-mode spare-copy filter below.
  if (themeTypes.length > 0) {
    rows = rows.map((r) => (isOfTypes(r, themeTypes) ? { ...r, theme: true } : r));
    rows.push(...(await readThemeCards(deck.commanderIds, [...deckIds], identity, themeTypes, bracket < 3, rows, mode === "owned" ? userId : null)));
  }
  // The availability read lists owned cards alone, and `free` leaves out copies another deck holds (this deck
  // excluded, so its own placements do not count against it). Owned mode needs it and fails with it; Buy some and
  // Budget only price by it, so a failed read prices every card as a buy, as before the held-copy rule.
  const read = loadAvailability(userId, { oracleIds: rows.map((r) => r.oracleId), excludeDeckId: deckId });
  const seen = mode === "owned" ? await read : await read.catch((err) => {
    reportSurvived("guided.pool-claims", err);
    console.warn("loadGuidedPool: no claims — every pool card is priced as a buy", err);
    return null;
  });
  // Only SPARE copies in owned mode; a held copy is a buy (H1), which owned mode never makes.
  if (mode === "owned") rows = rows.filter((r) => isSpareCopy(seen?.get(r.oracleId)));
  // H7 (`docs/agents/held-copies.md`): a spare copy costs $0 in every mode, so it never counts toward the budget,
  // the per-card cap or To buy. A held copy keeps its price: a second copy is bought (H1).
  const spare = new Set(rows.filter((r) => isSpareCopy(seen?.get(r.oracleId))).map((r) => r.oracleId));
  const ids = [...deckIds, ...rows.map((r) => r.oracleId)];
  const prices = await loadPrices(ids, [], [], store);
  const cents = new Map(ids.map((id) => [id, !deckIds.has(id) && spare.has(id) ? 0 : cheapestNow(prices, id)] as const));
  return { deck: assembleDeck(deck.lines, cents), pool: assemblePool(rows, cents, deckIds) };
}
