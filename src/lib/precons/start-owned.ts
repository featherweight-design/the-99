/**
 * "Start with this precon" with "I own this precon" selected (Hugh, 2026-10-14): the box's copies go
 * into the collection AND to the deck they came in, in ONE transaction, in this order:
 *
 *   1. the add writes the copies (the ledger's own write, `applyCollectionChange`);
 *   2. inside it, the deck is written, pinned to the box's printings and committed as v0;
 *   3. the copies the box brought are RESERVED to that deck (`card_assignments`), so the claim model
 *      hands them to it and not, by seniority, to an older deck that was short of the same card;
 *   4. only then does the add read where its copies went and write its History entry, so "Went to"
 *      names the new deck.
 *
 * Anything that fails rolls all four back: the player has either the deck and the copies, or neither.
 * Undo of the add takes the reservations with the copies (`lockPreconReservations`, then `dropPreconReservations` once the revert has read its "before"); the deck is
 * linked to the add by `decks.precon_add_entry_id`, which is also how a retry finds the deck it made.
 * Not a "use server" module: it takes a user id.
 */
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { cardAssignments, cards, collectionHistory, decks } from "../../db/schema";
import { applyCollectionChange } from "../collection/write";
import { lockCardClaims } from "../decks/assign";
import { isBasicLand } from "../decks/grouping";
import { endPreconAlerts } from "./price-alerts";
import { preconSource } from "./added";
import { committedAnswer, preconAddLines, readPreconForAddIn } from "./add";
import { preparePreconDeckIn, writePreconDeckIn, type PreparedPreconDeck } from "./start";
import { prepareUpgradeIn, upgradedDeck, type UpgradePicks } from "./upgrade/apply";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type PreconStartResult =
  | { ok: true; deckId: string; entryId: string }
  /** `picks`: the picks sent are no longer the run's to make (`prepareUpgradeIn`'s "picks"); the run itself is still startable. */
  | { ok: false; reason: "notFound" | "failed" | "upgradeUnavailable" | "picks" };

/**
 * The copies to reserve to the new deck, by card: what the box brought, up to what the deck lists. A
 * commander is never reservable (`card_assignments`), and a basic is outside the claim model, so neither
 * is reserved. Pure, so a test can start from the lists.
 */
export function preconReservations(
  deck: Pick<PreparedPreconDeck, "cards">,
  brought: ReadonlyMap<string, number>,
  basics: ReadonlySet<string>,
): { oracleId: string; copies: number }[] {
  return deck.cards
    .filter((c) => !basics.has(c.oracleId))
    .map((c) => ({ oracleId: c.oracleId, copies: Math.min(c.quantity, brought.get(c.oracleId) ?? 0) }))
    .filter((r) => r.copies > 0)
    .sort((a, b) => (a.oracleId < b.oracleId ? -1 : a.oracleId > b.oracleId ? 1 : 0));
}

export async function startPreconOwned(
  userId: string,
  fileName: string,
  name: string,
  actionId: string,
  placements: boolean,
  /** An Upgrade this precon run the deck is started from: v0 the box, v1 its swaps. The box's own copies are what the add brings either way. */
  runId?: string,
  /** The adds and cuts the player kept from that run; absent, the whole run. */
  picks?: UpgradePicks,
): Promise<PreconStartResult> {
  // A retry: the deck this action made, found through its link. Read before the catalog, so an ingest
  // that replaced the precon since changes nothing.
  const answered = await retryAnswer(
    () => madeBy(userId, fileName, actionId),
    async () => (await committedAnswer(userId, fileName, actionId)) !== null,
    actionId,
  );
  if (answered) {
    // The first request may have committed and died before it ended them.
    if (answered.ok) await endPreconAlerts(userId, fileName);
    return answered;
  }

  // The box and the deck from ONE snapshot: the ingest replaces a precon's rows in one transaction, so two
  // reads could add one generation's box and start the next generation's deck, reserving against a list
  // the deck does not hold.
  const read = await db.transaction(async (tx) => {
    const box = await readPreconForAddIn(tx, fileName);
    if (!box) return null;
    const plain = await preparePreconDeckIn(tx, fileName);
    if (!runId) return { box, deck: plain };
    const up = await prepareUpgradeIn(tx, userId, fileName, runId, plain, picks);
    return typeof up === "string" ? { box, deck: null, refusal: up } : { box, deck: { ...plain, upgrade: up }, refusal: null };
  }, { isolationLevel: "repeatable read" });
  if (!read) return { ok: false, reason: "notFound" };
  // A stale pick is the player's to make again, not the run gone: the dialog keeps the run (`start-precon.tsx`).
  if (!read.deck) return { ok: false, reason: read.refusal === "picks" ? "picks" : "upgradeUnavailable" };
  const { box, deck } = read;
  // The copies the box brought go to the deck they are in: the swapped list, so a cut card is added to the collection and reserved to nothing.
  const listed = deck.upgrade ? upgradedDeck(deck, deck.upgrade).cards : deck.cards;
  const lines = preconAddLines(box.cards, box.tokens);
  const brought = new Map<string, number>();
  for (const item of lines.items) brought.set(item.oracleId, (brought.get(item.oracleId) ?? 0) + item.quantity);

  let deckId: string | null = null;
  const result = await applyCollectionChange(
    userId,
    { kind: "add", items: lines.items, preconTokens: lines.tokens },
    {
      id: actionId,
      source: preconSource(fileName),
      ...(placements ? { placements } : {}),
      inside: async (tx) => {
        const basics = await basicIds(tx, listed.map((c) => c.oracleId));
        const reserve = preconReservations({ cards: listed }, brought, basics);
        // Every card's claim lock FIRST, sorted, before the deck row the commit locks: the order every
        // reservation write takes them in (`lockCardClaims`).
        for (const r of reserve) await lockCardClaims(tx, userId, r.oracleId);
        deckId = await writePreconDeckIn(tx, userId, name, deck, actionId);
        if (reserve.length > 0) {
          await tx.insert(cardAssignments).values(reserve.map((r) => ({ userId, oracleId: r.oracleId, deckId: deckId!, copies: r.copies })));
        }
      },
    },
  );
  if (result.status === "applied" && deckId) {
    await endPreconAlerts(userId, fileName);
    return { ok: true, deckId, entryId: actionId };
  }
  // A twin request committed between the check above and this write.
  if (result.status === "alreadyApplied") {
    const raced = await madeBy(userId, fileName, actionId);
    if (raced && raced !== "other") {
      await endPreconAlerts(userId, fileName);
      return { ok: true, deckId: raced, entryId: actionId };
    }
  }
  return { ok: false, reason: "failed" };
}

/**
 * A start already answered by an earlier write under the same id, or null when this one must run. The deck this
 * action made is its answer. An id some other write already used (an add with no deck, a card's add) is not this
 * start's, UNLESS that entry turns out to be this very start committing in the meantime: an overlapping retry can
 * see the entry land after it looked for the deck, so the deck is looked for again before the box is called
 * failed. Calling a committed box failed lets the pick forget its id, and a later press would add it twice.
 */
export async function retryAnswer(
  made: () => Promise<string | "other" | null>,
  committed: () => Promise<boolean>,
  actionId: string,
): Promise<PreconStartResult | null> {
  const first = await made();
  if (first === "other") return { ok: false, reason: "failed" };
  if (first) return { ok: true, deckId: first, entryId: actionId };
  if (!(await committed())) return null;
  const late = await made();
  if (late && late !== "other") return { ok: true, deckId: late, entryId: actionId };
  return { ok: false, reason: "failed" };
}

/**
 * The deck this action already made, or "other" when the id made a deck from a DIFFERENT precon: a retry
 * lands on its own deck, never on another precon's.
 */
async function madeBy(userId: string, fileName: string, actionId: string): Promise<string | "other" | null> {
  const [row] = await db.select({ id: decks.id, source: collectionHistory.source }).from(decks)
    .innerJoin(collectionHistory, eq(collectionHistory.id, decks.preconAddEntryId))
    .where(and(eq(decks.userId, userId), eq(decks.preconAddEntryId, actionId), eq(collectionHistory.userId, userId)));
  if (!row) return null;
  return row.source === preconSource(fileName) ? row.id : "other";
}

async function basicIds(tx: Tx, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx.select({ oracleId: cards.oracleId, typeLine: cards.typeLine }).from(cards).where(inArray(cards.oracleId, ids));
  return new Set(rows.filter((r) => isBasicLand(r.typeLine)).map((r) => r.oracleId));
}
