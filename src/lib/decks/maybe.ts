// The Maybeboard's moves, for a reader already signed in. Lives outside the "use server" file
// (`src/app/decks/maybe-actions.ts`) for the reason `add-card.ts` does: a function taking a `userId` there would be
// a callable endpoint for anyone's deck.
//
// Four moves, each returning the move that reverses it, so one Undo undoes the WHOLE move the receipt named:
//   park      card -> box (insert only; the 99 is untouched)         undo: unpark
//   unpark    card out of the box (the box row goes)                  undo: park, with its source and date back
//   promote   box -> 99 (Add to deck: insert into the draft, drop the box row)   undo: sendOut
//   sendOut   99 -> box (a Proposed cut, a Suggested changes cut: leave the 99 and park, one transaction)   undo: promote
//
// Nothing here moves a count, the analysis, the bracket, Shopping or the buy list: only `promote` and `sendOut` write
// `deck_cards`, and they stamp the deck through the same paths an add and a remove already use.
//
// "Never in the list if in the 99": the `deck_cards` insert trigger (migration `maybeboard`) deletes the box row on any
// add, so this file never has to remember it. A basic land that stacks takes an UPDATE and fires nothing, so `promote`
// deletes the row itself and `readMaybe` leaves out any card the deck holds.
import { and, eq, inArray, sql } from "drizzle-orm";

import { db } from "../../db";
import { cards, deckCards, deckMaybeCards, decks } from "../../db/schema";
import { maybeCopy } from "../copy/maybe";
import { lockedCardsCopy } from "../copy/locked-cards";
import { isUuid } from "../uuid";
import { addCardToDeckFor } from "./add-card";
import { removeOneCopyIn } from "./remove-card";
import { requireDeck } from "./read";

/** Rows one deck's box holds: a signed-in owner cannot grow the table or the deck payload without bound. */
export const MAYBE_LIMIT = 200;

export const MAYBE_SOURCES = ["search", "details", "cuts", "suggested", "list", "fits"] as const;
export type MaybeSource = (typeof MAYBE_SOURCES)[number];

/** The reverse of a move, held by the client for the receipt's Undo. `addedAt` is an ISO instant (park and sendOut). */
export type MaybeUndo = {
  op: "unpark" | "park" | "promote" | "sendOut";
  oracleId: string;
  source: MaybeSource;
  addedAt: string | null;
};

export type MaybeResult =
  /** `sent`: the cards a move of several put on the box, which are all its Undo takes back. */
  | { ok: true; changed: boolean; undo: MaybeUndo | null; deckChanged: boolean; sent?: string[] }
  | { ok: false; message: string };

const refused = (message: string): MaybeResult => ({ ok: false, message });
const NOTHING: Extract<MaybeResult, { ok: true }> = { ok: true, changed: false, undo: null, deckChanged: false };

export function isMaybeSource(value: unknown): value is MaybeSource {
  return typeof value === "string" && (MAYBE_SOURCES as readonly string[]).includes(value);
}

// A date the box wrote itself: past the app's first day, never ahead of the clock (a forged token cannot pin a row to
// the top of the list or past Postgres's timestamp range).
const sensibleInstant = (iso: string): boolean => {
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= Date.UTC(2024, 0, 1) && t <= Date.now() + 86_400_000;
};

/** Wire input to a typed Undo, or null. The token comes from the client, so every field is checked. */
export function parseMaybeUndo(value: unknown): MaybeUndo | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (v.op !== "unpark" && v.op !== "park" && v.op !== "promote" && v.op !== "sendOut") return null;
  if (!isUuid(v.oracleId) || !isMaybeSource(v.source)) return null;
  if (v.addedAt !== null && !(typeof v.addedAt === "string" && sensibleInstant(v.addedAt))) return null;
  return { op: v.op, oracleId: v.oracleId as string, source: v.source, addedAt: v.addedAt as string | null };
}

const dateOf = (iso: string | null): Date | null => (iso ? new Date(iso) : null);

/** Send a card to the box without touching the 99. A card the deck holds, or leads, is refused in words. */
export async function parkFor(
  userId: string,
  deckId: string,
  oracleId: string,
  source: MaybeSource,
  addedAt: Date | null = null,
): Promise<MaybeResult> {
  await requireDeck(deckId, userId);
  return db.transaction(async (tx) => {
    // The deck row first, as every deck write takes it: a concurrent add or commander change serializes here, so the
    // reads below cannot go stale before the insert. The commander is read under the lock for the same reason.
    const { rows: [lead] } = await tx.execute<{ commander_oracle_id: string | null; partner_oracle_id: string | null }>(
      sql`select commander_oracle_id, partner_oracle_id from ${decks} where ${decks.id} = ${deckId} for update`);
    if (oracleId === lead?.commander_oracle_id || oracleId === lead?.partner_oracle_id) return refused(maybeCopy.error.inDeck);
    const [card] = await tx.select({ oracleId: cards.oracleId }).from(cards).where(eq(cards.oracleId, oracleId));
    if (!card) return refused(maybeCopy.error.fallback);
    const [held] = await tx.select({ oracleId: deckCards.oracleId }).from(deckCards)
      .where(and(eq(deckCards.deckId, deckId), eq(deckCards.oracleId, oracleId)));
    if (held) return refused(maybeCopy.error.inDeck);
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(deckMaybeCards).where(eq(deckMaybeCards.deckId, deckId));
    if (n >= MAYBE_LIMIT) return refused(maybeCopy.error.full);
    const inserted = await tx.insert(deckMaybeCards)
      .values({ deckId, oracleId, source, ...(addedAt ? { addedAt } : {}) })
      .onConflictDoNothing()
      .returning({ oracleId: deckMaybeCards.oracleId });
    // Already on the box: pressing twice is one card, and nothing to undo.
    if (inserted.length === 0) return NOTHING;
    return { ok: true, changed: true, deckChanged: false, undo: { op: "unpark", oracleId, source, addedAt: null } } satisfies MaybeResult;
  });
}

/** Send several cards to the box in one move (Refine strategy). One the deck holds, or leads, is passed over: the reader asked for the rest. */
export async function parkManyFor(userId: string, deckId: string, oracleIds: readonly string[], source: MaybeSource): Promise<MaybeResult> {
  await requireDeck(deckId, userId);
  return db.transaction(async (tx) => {
    // The deck row first, as `parkFor` takes it.
    const { rows: [lead] } = await tx.execute<{ commander_oracle_id: string | null; partner_oracle_id: string | null }>(
      sql`select commander_oracle_id, partner_oracle_id from ${decks} where ${decks.id} = ${deckId} for update`);
    const known = await tx.select({ oracleId: cards.oracleId }).from(cards).where(inArray(cards.oracleId, [...oracleIds]));
    const held = await tx.select({ oracleId: deckCards.oracleId }).from(deckCards)
      .where(and(eq(deckCards.deckId, deckId), inArray(deckCards.oracleId, [...oracleIds])));
    const boxed = await tx.select({ oracleId: deckMaybeCards.oracleId }).from(deckMaybeCards).where(eq(deckMaybeCards.deckId, deckId));
    const out = new Set([...held, ...boxed].map((c) => c.oracleId));
    const going = known.map((c) => c.oracleId).filter((id) => !out.has(id) && id !== lead?.commander_oracle_id && id !== lead?.partner_oracle_id);
    if (going.length === 0) return { ...NOTHING, sent: [] };
    if (boxed.length + going.length > MAYBE_LIMIT) return refused(maybeCopy.error.full);
    await tx.insert(deckMaybeCards).values(going.map((oracleId) => ({ deckId, oracleId, source }))).onConflictDoNothing();
    return { ok: true, changed: true, deckChanged: false, undo: null, sent: going } satisfies MaybeResult;
  });
}

/** Take several cards off the box: the Undo of `parkManyFor`. */
export async function unparkManyFor(userId: string, deckId: string, oracleIds: readonly string[]): Promise<MaybeResult> {
  await requireDeck(deckId, userId);
  const gone = await db.delete(deckMaybeCards).where(and(eq(deckMaybeCards.deckId, deckId), inArray(deckMaybeCards.oracleId, [...oracleIds])))
    .returning({ oracleId: deckMaybeCards.oracleId });
  return gone.length === 0 ? NOTHING : { ok: true, changed: true, deckChanged: false, undo: null };
}

/** Take a card off the box (the row's ✕). The card is not added to the deck. */
export async function unparkFor(userId: string, deckId: string, oracleId: string): Promise<MaybeResult> {
  await requireDeck(deckId, userId);
  const [gone] = await db.delete(deckMaybeCards)
    .where(and(eq(deckMaybeCards.deckId, deckId), eq(deckMaybeCards.oracleId, oracleId)))
    .returning({ source: deckMaybeCards.source, addedAt: deckMaybeCards.addedAt });
  if (!gone) return NOTHING;
  const undo: MaybeUndo = { op: "park", oracleId, source: gone.source as MaybeSource, addedAt: gone.addedAt.toISOString() };
  return { ok: true, changed: true, deckChanged: false, undo };
}

/** Add to deck: the same add every other door runs (validation, the 99 cap), then the box row goes. */
export async function promoteFor(userId: string, deckId: string, oracleId: string): Promise<MaybeResult> {
  // Read the box row BEFORE the add: the insert trigger deletes it the moment the card enters the 99, and the Undo
  // needs its source and date. The owner check is `addCardToDeckFor`'s; a row of another deck's id reads as nothing.
  const [before] = await db.select({ source: deckMaybeCards.source, addedAt: deckMaybeCards.addedAt }).from(deckMaybeCards)
    .where(and(eq(deckMaybeCards.deckId, deckId), eq(deckMaybeCards.oracleId, oracleId)));
  // `retag`: a card coming back from the box wakes its dormant tags. Dormant rows live only inside the draft that removed
  // the card (the commit deletes them), so a card with any is coming back into the draft it left, as a Discard would
  // bring it back. The box row's source cannot say whether the card was SENT ("suggested" is both a Suggested changes
  // cut's send and an addition's park), and it need not: a card that never left this draft has no dormant tags to wake.
  const retag = before !== undefined;
  const outcome = await addCardToDeckFor(userId, deckId, oracleId, { relock: false, retag });
  if (outcome.wrote === "refused") return refused(outcome.result.ok ? maybeCopy.error.fallback : outcome.result.message);
  // The trigger already cleared a singleton; this covers a basic stacked by an update, and a card that was never on
  // the box.
  const [after] = await db.delete(deckMaybeCards)
    .where(and(eq(deckMaybeCards.deckId, deckId), eq(deckMaybeCards.oracleId, oracleId)))
    .returning({ source: deckMaybeCards.source, addedAt: deckMaybeCards.addedAt });
  const row = after ?? before;
  // `held`: the deck already had it, so nothing was added and there is nothing to reverse.
  if (outcome.wrote === "held") return { ...NOTHING, changed: row !== undefined };
  // A card that was not on the box has nothing to return to: an Undo would park a card the reader never parked.
  const undo: MaybeUndo | null = row
    ? { op: "sendOut", oracleId, source: row.source as MaybeSource, addedAt: row.addedAt.toISOString() }
    : null;
  return { ok: true, changed: true, deckChanged: true, undo };
}

/** Send a card out of the 99 to the box, as one transaction: a locked card refuses and nothing moves. */
export async function sendOutFor(
  userId: string,
  deckId: string,
  oracleId: string,
  source: MaybeSource,
  addedAt: Date | null = null,
): Promise<MaybeResult> {
  await requireDeck(deckId, userId);
  return db.transaction(async (tx) => {
    // The deck row first, as `parkFor` takes it: two sends (or a send and a park from another tab) serialize here, so
    // the stack and the box's count below cannot go stale before the insert, and the cap holds.
    await tx.execute(sql`select 1 from ${decks} where ${decks.id} = ${deckId} for update`);
    // A basic stacked past one copy stays in the 99 after a removal, and the box never holds a card the deck holds:
    // refuse in words rather than remove a copy and report a park that did not happen.
    const [stack] = await tx.select({ quantity: deckCards.quantity }).from(deckCards)
      .where(and(eq(deckCards.deckId, deckId), eq(deckCards.oracleId, oracleId)));
    if (stack && stack.quantity > 1) return refused(maybeCopy.error.inDeck);
    // The box's cap, as a park checks it: a full box refuses before the 99 loses the card.
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(deckMaybeCards).where(eq(deckMaybeCards.deckId, deckId));
    if (n >= MAYBE_LIMIT) return refused(maybeCopy.error.full);
    const outcome = await removeOneCopyIn(tx, deckId, oracleId);
    if (outcome === "gone") return refused(maybeCopy.error.notInDeck);
    if (outcome === "locked") return refused(lockedCardsCopy.remove.refused);
    await tx.insert(deckMaybeCards)
      .values({ deckId, oracleId, source, ...(addedAt ? { addedAt } : {}) })
      .onConflictDoNothing();
    return { ok: true, changed: true, deckChanged: true, undo: { op: "promote", oracleId, source, addedAt: null } } satisfies MaybeResult;
  });
}

/** Reverse a move from the token its receipt carried. Idempotent: a reverse that finds nothing to do says so. */
export async function undoFor(userId: string, deckId: string, undo: MaybeUndo): Promise<MaybeResult> {
  switch (undo.op) {
    case "unpark": return unparkFor(userId, deckId, undo.oracleId);
    case "park": return parkFor(userId, deckId, undo.oracleId, undo.source, dateOf(undo.addedAt));
    case "promote": return promoteFor(userId, deckId, undo.oracleId);
    case "sendOut": return sendOutFor(userId, deckId, undo.oracleId, undo.source, dateOf(undo.addedAt));
  }
}

export type MaybeRow = { oracleId: string; source: MaybeSource; addedAt: string };

/**
 * The deck's box, newest first, for its OWNER (the owner is in the statement's own join, so a stranger's deck id reads
 * as nothing). It leaves out a commander and any card the 99 holds, so the "never in the list if in the 99" rule shows
 * even where the trigger cannot fire (a stacked basic). Aliased and qualified: Drizzle drops the qualification of a
 * correlated column in a single-table select (`code-rules.md`), so this is plain SQL.
 */
export async function readMaybe(userId: string, deckId: string): Promise<MaybeRow[]> {
  const { rows } = await db.execute<{ oracle_id: string; source: string; added_at: Date | string }>(sql`
    select m.oracle_id, m.source, m.added_at
    from deck_maybe_cards m
    join decks d on d.id = m.deck_id
    where m.deck_id = ${deckId}
      and d.user_id = ${userId}
      and m.oracle_id <> d.commander_oracle_id
      and (d.partner_oracle_id is null or m.oracle_id <> d.partner_oracle_id)
      and not exists (select 1 from deck_cards dc where dc.deck_id = m.deck_id and dc.oracle_id = m.oracle_id)
    order by m.added_at desc, m.oracle_id
  `);
  return rows.map((r) => ({ oracleId: r.oracle_id, source: r.source as MaybeSource, addedAt: new Date(r.added_at).toISOString() }));
}
