import { and, eq, inArray } from "drizzle-orm";

import { db } from "../../../db";
import { cards, decks, guidedBuilds } from "../../../db/schema";
import { shortCommanderName } from "../../copy/decks-builder";
import { guidedBuildCopy } from "../../copy/guided-build";
import { priceState, type PriceFact } from "../../cards/price-fact";
import { withOwnedCardArt } from "../../collection/owned-printings";
import { loadPrices } from "../../decks/price-query";
import { withoutStrayClose } from "../../model/stray-close";
import { readerStoreForPage } from "../../stores/preference";
import type { DraftCard, StartRow } from "../draft";
import { KEY_REASON_WORDS } from "./prompt";
import type { ReadyCard, ReadyRole } from "../ready-v2";
import { reportSurvived } from "../../sentry/survived";

/** A card's reason as Ready shows it: a key-role card's sentence is at most 25 words (`KEY_REASON_WORDS`); a longer one is cut. */
export const READY_REASON_WORDS = KEY_REASON_WORDS.max;

/** The catalog facts a Ready card draws: its name and image (the player's own printing where they own one). */
export type ReadyCardInfo = { name: string; imageUri: string | null };

/** A reason held to `READY_REASON_WORDS`: a longer one (a run stored before the cap) is cut at the cap and marked as cut. A run stored before `checkDraft` dropped a stray JSON close reads without it too. */
export function readyReason(reason: string | null): string | null {
  const words = withoutStrayClose(reason ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return null;
  return words.length <= READY_REASON_WORDS ? words.join(" ") : `${words.slice(0, READY_REASON_WORDS).join(" ").replace(/[,;:.]$/, "")}…`;
}

/**
 * Guided v2 Ready's "What's in the 99" (addendum-ready-trust R3; Ready cards round, 2026-12-21): the run's drafted cards by role,
 * each with its reason, whether the player kept it, whether it is a buy, its image and price. SERVER-ONLY callers; pure. Read from
 * the run's own stored draft, never the deck as it is now: Ready says what the run built. The lands come last as their own
 * `lands` entry, a basic stacked once with its copies.
 */
export function rolesOf(draft: readonly DraftCard[], info: ReadonlyMap<string, ReadyCardInfo>, mine: ReadonlySet<string>, prices: ReadonlyMap<string, PriceFact> = new Map()): ReadyRole[] {
  const by = new Map<string, ReadyCard[]>();
  const lands: ReadyCard[] = [];
  for (const d of draft) {
    const card = info.get(d.oracleId);
    if (!card) continue;
    const reason = readyReason(d.reason) ?? (d.by === "topUp" ? guidedBuildCopy.run.result.roles.topUp : null);
    const ready: ReadyCard = {
      oracleId: d.oracleId, name: card.name, imageUri: card.imageUri, reason, kept: mine.has(d.oracleId), buy: d.buy === true,
      price: prices.get(d.oracleId) ?? null, ...(d.quantity > 1 ? { quantity: d.quantity } : {}),
    };
    if (d.land) { lands.push(ready); continue; }
    const role = d.role ?? "utility";
    if (!by.has(role)) by.set(role, []);
    by.get(role)!.push(ready);
  }
  const roles = [...by].map(([role, list]) => ({ role, cards: list }));
  return lands.length > 0 ? [...roles, { role: "lands", cards: lands }] : roles;
}

/**
 * The read's prices as Ready draws them, one card at a time with no table-wide date beside them: a price that is no longer live
 * (`priceState` reads it sold out) says so itself, `soldOut: true`, rather than reading as today's price.
 */
export function livePrices(read: { prices: ReadonlyMap<string, PriceFact>; newestAsOf: Date | null }): Map<string, PriceFact> {
  return new Map([...read.prices].map(([id, fact]) => [id, priceState(fact, read.newestAsOf) === "soldOut" ? { ...fact, soldOut: true as const } : fact]));
}

/** The run's roles and the commander's short name (the weighed row's head); nulls when the run is not the reader's or holds no draft. */
export async function readDraftReady(userId: string, deckId: string, runId: string): Promise<{ roles: ReadyRole[] | null; commanderName: string | null }> {
  const [run] = await db.select({ draft: guidedBuilds.draft, kept: guidedBuilds.kept, startDeck: guidedBuilds.startDeck, commander: decks.commanderOracleId, partner: decks.partnerOracleId })
    .from(guidedBuilds).innerJoin(decks, eq(decks.id, guidedBuilds.deckId))
    .where(and(eq(guidedBuilds.id, runId), eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.userId, userId), eq(decks.userId, userId))).limit(1);
  if (!run) return { roles: null, commanderName: null };
  const heads = [run.commander, ...(run.partner ? [run.partner] : [])];
  const draft = run.draft ?? [];
  const ids = [...new Set([...heads, ...draft.map((d) => d.oracleId)])];
  const rows = ids.length === 0 ? [] : await db.select({ oracleId: cards.oracleId, name: cards.name, imageUri: cards.imageUri, artCropUri: cards.artCropUri }).from(cards).where(inArray(cards.oracleId, ids));
  const names = new Map(rows.map((r) => [r.oracleId, r.name]));
  const commanderName = heads.map((h) => names.get(h)).filter((n): n is string => !!n).map(shortCommanderName).join(" and ") || null;
  if (draft.length === 0) return { roles: null, commanderName };
  // The images and prices are helps: a failed read leaves the catalog's image and no price, never the list.
  const draftIds = [...new Set(draft.map((d) => d.oracleId))];
  const [drawn, prices] = await Promise.all([
    withOwnedCardArt(userId, rows.filter((r) => draftIds.includes(r.oracleId))).catch((error) => {
      reportSurvived("guided.ready-art", error);
      return rows;
    }),
    readerStoreForPage(userId).then((store) => loadPrices(draftIds, [], [], store)).then(livePrices).catch((error) => {
      reportSurvived("guided.ready-prices", error);
      return new Map<string, PriceFact>();
    }),
  ]);
  const info = new Map(drawn.map((r) => [r.oracleId, { name: r.name, imageUri: r.imageUri ?? null }]));
  // The player's own rows (not the fill's) and the ones they kept stay whatever the draft said: Ready marks them "stays in".
  const mine = new Set([...run.kept, ...(run.startDeck ?? []).filter((r: StartRow) => !r.auto).map((r) => r.oracleId)]);
  return { roles: rolesOf(draft, info, mine, prices), commanderName };
}
