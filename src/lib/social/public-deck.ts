/**
 * A deck read by its public link (handoff `design_handoff_the99_public_deck_link` L6, L7, L11): the one read that shows a
 * player's deck to a STRANGER. Its grant is the token, matched in the same statement that finds the deck, as every
 * cross-user read here joins its grant; deselecting writes the token to null, so the next request finds nothing.
 *
 * What it returns is the friend page's cut and less (L7): the catalog's facts for each card and the deck's own printing
 * and film (Hugh, 2026-12-18), and nothing else about the owner or anyone reading. No name of theirs (Hugh Q1), no price,
 * availability, proxy, lock, auto tag, note, Maybeboard, token, ownership or part-foil count, and no deck id: the page is
 * addressed by the token alone.
 *
 * Read live on every request (Hugh Q3: the list as it stands now), never cached, so a deselect ends the page at once.
 * The public page (`/d/<token>`) draws it. That page is a public surface, and `check:public-reads` keeps every public
 * surface out of `src/lib/social/`, so the guard names this one file as its exception (`TOKEN_GRANTED_READS`).
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { cards, commanderSupport, decks } from "../../db/schema";
import { deckBodySize } from "../decks/deck-size";
import { deckIdentity } from "../decks/format";
import { getDeckDetail } from "../decks/read";
import { cardTypeGroup, type DeckDetailCard } from "../decks/grouping";
import { isPublicToken } from "../decks/public-link-token";
import { publicDeckLinksEnabled } from "../decks/public-link-flag";
import { resolveFlags } from "../flags/snapshot";
import { publicSlug } from "../public/slug";

/**
 * One card as a stranger sees it. Spelled out field by field (`publicCard`), never spread. The art and the film are the
 * deck's own printing (Hugh, 2026-12-18: showing the deck as built is the point of the link, as Moxfield's and
 * Archidekt's public decks do): the copy the owner holds, else the deck's pin, else the catalog's image. Nothing else
 * about the owner's collection: no part-foil count, no ownership, no price.
 */
export type PublicDeckCard = Pick<
  DeckDetailCard,
  "oracleId" | "name" | "typeLine" | "cardTypeGroup" | "role" | "cmc" | "quantity" | "manaCost" | "imageUri" | "layout" | "commander"
  | "notLegal" | "foil"
> & {
  /** The card's public page (`/card/<slug>`, L8). */
  slug: string;
  /** The drawn printing as `SOC · 8`, or null when the deck names none (the catalog's image is drawn). */
  printing: string | null;
};

/** `SOC · 8`, the public card page's printing line, from the deck's set and number. */
function printingLabel(setCode: string | null | undefined, collectorNumber: string | null | undefined): string | null {
  return setCode && collectorNumber ? `${setCode.toUpperCase()} · ${collectorNumber}` : null;
}

export type PublicDeck = {
  /** The deck's own name, as its owner typed it. Never the owner's name. */
  name: string;
  /** The commander first, then the second of a pair. */
  commanders: PublicDeckCard[];
  /** The list, commanders excluded, in the owner's order. */
  cards: PublicDeckCard[];
  colorIdentity: string[];
  /** The commander's catalog art crop, for the link preview. */
  artCropUri: string | null;
  built: number;
  bodySize: number;
  /** Whether the first commander has a public commander page (a `commander_support` row), so "as a commander →" never 404s. */
  commanderPage: boolean;
};

/** The deck a token names, with its owner, or nothing. Apart so a test can render its SQL. */
export function tokenDeckQuery(token: string) {
  return db.select({ id: decks.id, userId: decks.userId }).from(decks).where(eq(decks.publicToken, token));
}

/**
 * The deck behind a public link, or null: a value that is not a token, a token no deck holds (never made, deselected,
 * replaced, the deck deleted or its owner purged), or the owner's switch off. Every null is the same 404, so a stranger
 * cannot tell a withdrawn link from a typo.
 *
 * The token is matched again AFTER the deck was read, so a link deselected while the read ran returns nothing rather
 * than what was read past that.
 */
export async function loadPublicDeck(token: unknown): Promise<PublicDeck | null> {
  if (!isPublicToken(token)) return null;
  const [row] = await tokenDeckQuery(token);
  if (!row) return null;
  // An opened link rides its OWNER's switch (`public-link-flag.ts`), read server-side; the visitor learns only whether
  // the link works.
  // The memoised snapshot (`resolveFlags`, as `rule-zero-table.ts` reads an owner's), so a crawler costs no overrides read.
  if (!publicDeckLinksEnabled(await resolveFlags(row.userId))) return null;
  const detail = await getDeckDetail(row.id, row.userId, Promise.resolve(null));
  if (!detail) return null;
  const [still] = await db.select({ id: decks.id }).from(decks).where(and(eq(decks.id, row.id), eq(decks.publicToken, token)));
  if (!still) return null;
  const all = [detail.commander, ...(detail.partner ? [detail.partner] : []), ...detail.cards];
  const [art, [support]] = await Promise.all([
    catalogArt([...new Set(all.map((c) => c.oracleId))]),
    db.select({ commanderOracleId: commanderSupport.commanderOracleId }).from(commanderSupport).where(eq(commanderSupport.commanderOracleId, detail.commander.oracleId)),
  ]);
  const commanders = [detail.commander, ...(detail.partner ? [detail.partner] : [])].map((c): PublicDeckCard => ({
    oracleId: c.oracleId,
    name: c.name,
    typeLine: c.typeLine,
    cardTypeGroup: cardTypeGroup(c.typeLine),
    role: "other",
    cmc: c.cmc ?? 0,
    quantity: 1,
    manaCost: c.manaCost,
    imageUri: c.imageUri ?? art.get(c.oracleId)?.imageUri ?? null,
    ...(c.imageUri && c.foil ? { foil: c.foil } : {}),
    printing: c.imageUri ? printingLabel(c.printedSetCode, c.printedCollectorNumber) : null,
    layout: c.layout ?? null,
    commander: true,
    // A catalog fact about the card (banned mark handoff, C2), never about its owner.
    ...(c.notLegal ? { notLegal: true as const } : {}),
    slug: publicSlug(c.name, c.oracleId),
  }));
  return {
    name: detail.name,
    commanders,
    cards: detail.cards.map((c) => publicCard(c, art)),
    colorIdentity: deckIdentity(detail.commander.colorIdentity, detail.partner?.colorIdentity ?? null),
    artCropUri: detail.commander.artCropUri ?? art.get(detail.commander.oracleId)?.artCropUri ?? null,
    built: detail.built,
    bodySize: deckBodySize(detail.partner !== null),
    commanderPage: support !== undefined,
  };
}

type CatalogArt = ReadonlyMap<string, { imageUri: string | null; artCropUri: string | null }>;

/** The catalog's own image and crop for each card, in one read: the fallback for a card the deck draws no art for. */
async function catalogArt(oracleIds: string[]): Promise<CatalogArt> {
  if (oracleIds.length === 0) return new Map();
  const rows = await db.select({ oracleId: cards.oracleId, imageUri: cards.imageUri, artCropUri: cards.artCropUri })
    .from(cards).where(inArray(cards.oracleId, oracleIds));
  return new Map(rows.map((r) => [r.oracleId, { imageUri: r.imageUri, artCropUri: r.artCropUri }]));
}

/** The stranger-safe cut of one card: a field added to `DeckDetailCard` later (a price, a plan) cannot reach a stranger by default. */
export function publicCard(c: DeckDetailCard, art: CatalogArt): PublicDeckCard {
  return {
    oracleId: c.oracleId,
    name: c.name,
    typeLine: c.typeLine,
    cardTypeGroup: c.cardTypeGroup,
    role: c.role,
    cmc: c.cmc,
    quantity: c.quantity,
    manaCost: c.manaCost,
    imageUri: c.imageUri ?? art.get(c.oracleId)?.imageUri ?? null,
    // The film only over the deck's own art, as every tile draws it.
    ...(c.imageUri && c.foil ? { foil: c.foil } : {}),
    printing: c.imageUri ? printingLabel(c.printedSetCode, c.printedCollectorNumber) : null,
    layout: c.layout,
    commander: c.commander,
    // A catalog fact about the card (banned mark handoff, C2), never about its owner.
    ...(c.notLegal ? { notLegal: true as const } : {}),
    slug: publicSlug(c.name, c.oracleId),
  };
}
