// Per-deck card tags (handoff `design_handoff_the99_card_tags`, READINESS clarifications 2, 4 and 5): the deck page's
// read and the four writes behind the Tags step and a tag group's ⋮. Every statement names the OWNER in its own SQL,
// so a stranger's deck id reads as nothing and writes nothing. Every write takes the deck row's lock first, as
// `setCardLocked` does, so it serialises with a removal's `pruneOrphanLocks` and a tag cannot land on a card that has
// just left. Plain SQL with aliases throughout (`code-rules.md`: Drizzle drops a correlated column's qualification).
//
// MEMBERSHIP IS `deck_cards` ALONE. A commander has no ⋮, so it is never tagged; a dormant row (a card that left) is
// never read.

import { sql } from "drizzle-orm";

import { db } from "../../db";
import { canonicalTag, normalizeTag, tagKey } from "./card-tag-rules";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** One card's tag in one deck, as the client holds it. */
export type CardTag = { oracleId: string; tag: string };
/** A tag from the reader's other decks (R2 X1): its spelling and how many decks carry it. */
export type ElsewhereTag = { tag: string; decks: number };
export type DeckCardTags = { tags: CardTag[]; elsewhere: ElsewhereTag[] };

/** The write's answer: the spelling the server stored (case-blind reuse, T4), or a refusal for the caller's words. */
export type TagWrite = { ok: true; tag: string } | { ok: false; reason: "bad" | "gone" };

/**
 * The deck page's tags: this deck's live tags on cards it holds, each card's in the order they were put on (the Tags
 * row's hint names the first, T1), and the reader's tags from their OTHER decks that
 * this deck does not have yet (X1), most decks first, then A to Z. One spelling per other-deck tag: the most used.
 */
export async function loadDeckCardTags(userId: string, deckId: string): Promise<DeckCardTags> {
  const [here, there] = await Promise.all([
    db.execute<{ oracle_id: string; tag: string }>(sql`
      select t.oracle_id, t.tag
      from deck_card_tags t
      join decks d on d.id = t.deck_id
      where t.deck_id = ${deckId}
        and d.user_id = ${userId}
        and t.removed_at is null
        and exists (select 1 from deck_cards dc where dc.deck_id = t.deck_id and dc.oracle_id = t.oracle_id)
      order by t.created_at, lower(t.tag), t.oracle_id
    `),
    db.execute<{ tag: string; decks: number }>(sql`
      select mode() within group (order by t.tag) as tag, count(distinct t.deck_id)::int as decks
      from deck_card_tags t
      join decks d on d.id = t.deck_id
      where d.user_id = ${userId}
        and t.deck_id <> ${deckId}
        and t.removed_at is null
        and exists (select 1 from deck_cards dc where dc.deck_id = t.deck_id and dc.oracle_id = t.oracle_id)
      group by lower(t.tag)
      order by decks desc, lower(mode() within group (order by t.tag))
    `),
  ]);
  const tags = here.rows.map((r) => ({ oracleId: r.oracle_id, tag: r.tag }));
  const mine = new Set(tags.map((t) => tagKey(t.tag)));
  const elsewhere = there.rows.filter((r) => !mine.has(tagKey(r.tag))).map((r) => ({ tag: r.tag, decks: Number(r.decks) }));
  return { tags, elsewhere };
}

/** Lock the reader's deck row, or say it is not theirs. */
async function lockDeck(tx: Tx, deckId: string, userId: string): Promise<boolean> {
  const { rows } = await tx.execute(sql`select 1 from decks d where d.id = ${deckId} and d.user_id = ${userId} for update`);
  return rows.length > 0;
}

/** This deck's live tag spellings, and the reader's other decks', for case-blind reuse. */
async function spellings(tx: Tx, deckId: string, userId: string): Promise<{ here: string[]; elsewhere: string[] }> {
  const { rows } = await tx.execute<{ tag: string; here: boolean }>(sql`
    select distinct t.tag, (t.deck_id = ${deckId}) as here
    from deck_card_tags t
    join decks d on d.id = t.deck_id
    where d.user_id = ${userId} and t.removed_at is null
  `);
  return { here: rows.filter((r) => r.here).map((r) => r.tag), elsewhere: rows.filter((r) => !r.here).map((r) => r.tag) };
}

/**
 * Put a tag on a card, or take it off (T3, T4, X2). On: the typed words take an existing spelling case-blind, this
 * deck's first, then another deck's, and the card must be in the deck's `deck_cards`. Off: case-blind, live or
 * dormant. Idempotent both ways.
 */
export async function setCardTagFor(userId: string, deckId: string, oracleId: string, raw: unknown, on: boolean): Promise<TagWrite> {
  const typed = normalizeTag(raw);
  if (!typed) return { ok: false, reason: "bad" };
  return db.transaction(async (tx) => {
    if (!(await lockDeck(tx, deckId, userId))) return { ok: false, reason: "gone" } as const;
    if (!on) {
      await tx.execute(sql`
        delete from deck_card_tags
        where deck_id = ${deckId} and oracle_id = ${oracleId} and lower(tag) = lower(${typed})
      `);
      return { ok: true, tag: typed } as const;
    }
    const { rows: [member] } = await tx.execute<{ held: boolean }>(sql`
      select exists (select 1 from deck_cards dc where dc.deck_id = ${deckId} and dc.oracle_id = ${oracleId}) as held
    `);
    if (!member?.held) return { ok: false, reason: "gone" } as const;
    const known = await spellings(tx, deckId, userId);
    const tag = canonicalTag(typed, known.here, known.elsewhere);
    await tx.execute(sql`
      insert into deck_card_tags (deck_id, oracle_id, tag) values (${deckId}, ${oracleId}, ${tag})
      on conflict (deck_id, oracle_id, lower(tag)) do update set removed_at = null,
        created_at = case when deck_card_tags.removed_at is null then deck_card_tags.created_at else now() end
    `);
    return { ok: true, tag } as const;
  });
}

/**
 * Rename one of this deck's tags (T7), on its live and dormant rows alike. A new name that matches another of this
 * deck's tags case-blind MERGES into that tag's spelling (READINESS clarification 4): a card that carried both keeps
 * one. A change of case alone is allowed. Other decks keep their own spelling (X5).
 */
export async function renameDeckTagFor(userId: string, deckId: string, from: unknown, to: unknown): Promise<TagWrite> {
  const old = normalizeTag(from);
  const typed = normalizeTag(to);
  if (!old || !typed) return { ok: false, reason: "bad" };
  return db.transaction(async (tx) => {
    if (!(await lockDeck(tx, deckId, userId))) return { ok: false, reason: "gone" } as const;
    const known = await spellings(tx, deckId, userId);
    const others = known.here.filter((t) => tagKey(t) !== tagKey(old));
    const tag = canonicalTag(typed, others);
    // A card that already carries the target drops its old row rather than break the index.
    await tx.execute(sql`
      delete from deck_card_tags o
      where o.deck_id = ${deckId} and lower(o.tag) = lower(${old})
        and lower(${tag}) <> lower(${old})
        and exists (
          select 1 from deck_card_tags n
          where n.deck_id = o.deck_id and n.oracle_id = o.oracle_id and lower(n.tag) = lower(${tag})
        )
    `);
    await tx.execute(sql`
      update deck_card_tags set tag = ${tag}
      where deck_id = ${deckId} and lower(tag) = lower(${old})
    `);
    return { ok: true, tag } as const;
  });
}

/**
 * Delete one of this deck's tags (T7): off every card that carries it. Returns the cards it came off, which is all Undo
 * needs (READINESS clarification 5): Undo puts back exactly those rows, never a snapshot of the whole deck. `oracleIds`
 * are the live cards (the receipt's count); `dormant` the cards out of the deck in this draft, whose rows Undo puts
 * back dormant, so a Discard after the Undo still brings them back tagged.
 */
export async function deleteDeckTagFor(userId: string, deckId: string, raw: unknown): Promise<
  { ok: true; tag: string; oracleIds: string[]; dormant: string[] } | { ok: false; reason: "bad" | "gone" }
> {
  const typed = normalizeTag(raw);
  if (!typed) return { ok: false, reason: "bad" };
  return db.transaction(async (tx) => {
    if (!(await lockDeck(tx, deckId, userId))) return { ok: false, reason: "gone" } as const;
    // Dormant rows go too: the tag is gone from this deck, so a card brought back must not revive it.
    const { rows } = await tx.execute<{ oracle_id: string; tag: string; live: boolean }>(sql`
      delete from deck_card_tags
      where deck_id = ${deckId} and lower(tag) = lower(${typed})
      returning oracle_id, tag, (removed_at is null) as live
    `);
    const live = rows.filter((r) => r.live);
    return {
      ok: true,
      tag: live[0]?.tag ?? rows[0]?.tag ?? typed,
      oracleIds: live.map((r) => r.oracle_id),
      dormant: rows.filter((r) => !r.live).map((r) => r.oracle_id),
    } as const;
  });
}

/**
 * Delete's Undo: the tag back on the cards it came off. A card the deck holds takes it live; a card that was dormant
 * when the tag went takes it back dormant, where the deck still does not hold it. The spelling is the deck's live one
 * if a tag of the same name was made since the Delete (case-blind, as every write is), so the deck never holds two.
 * Idempotent.
 */
export async function restoreDeckTagFor(
  userId: string, deckId: string, raw: unknown, oracleIds: readonly string[], dormant: readonly string[] = [],
): Promise<TagWrite> {
  const typed = normalizeTag(raw);
  if (!typed) return { ok: false, reason: "bad" };
  return db.transaction(async (tx) => {
    if (!(await lockDeck(tx, deckId, userId))) return { ok: false, reason: "gone" } as const;
    const tag = canonicalTag(typed, (await spellings(tx, deckId, userId)).here);
    if (oracleIds.length > 0) {
      await tx.execute(sql`
        insert into deck_card_tags (deck_id, oracle_id, tag)
        select ${deckId}, dc.oracle_id, ${tag}
        from deck_cards dc
        where dc.deck_id = ${deckId} and dc.oracle_id = any(${sql.param([...oracleIds])}::uuid[])
        on conflict (deck_id, oracle_id, lower(tag)) do update set removed_at = null
      `);
    }
    if (dormant.length > 0) {
      await tx.execute(sql`
        insert into deck_card_tags (deck_id, oracle_id, tag, removed_at)
        select ${deckId}, d.oracle_id, ${tag}, now()
        from unnest(${sql.param([...dormant])}::uuid[]) as d(oracle_id)
        where not exists (select 1 from deck_cards dc where dc.deck_id = ${deckId} and dc.oracle_id = d.oracle_id)
        on conflict (deck_id, oracle_id, lower(tag)) do nothing
      `);
    }
    return { ok: true, tag } as const;
  });
}
