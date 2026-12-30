import { sql } from "drizzle-orm";
import { db } from "../../db";
import { cardRulings } from "../../db/schema";
import { fetchBulkIndex, streamBulkEntries } from "./bulk";

/**
 * Each card's rulings, in Wizards' own words, from Scryfall's `rulings` bulk (docs/agents/catalog-ingest-quirks.md,
 * "Rulings"). Scryfall's own notes ride the same file and are left out: the app calls these "From Wizards of the Coast".
 */
export type CardRuling = { date: string; text: string };
export type RulingsFeed = { cards: Map<string, CardRuling[]>; rulings: number; notWizards: number };

const BATCH_SIZE = 500;
/** A full file holds rulings for far more cards than this; fewer means a cut-off or changed one. */
export const MIN_CARDS = 5_000;
/** The share of the saved cards a new file must still hold: a card losing its rulings is rare, a fifth of them never. */
const KEEP_SHARE = 0.8;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** One list per card, newest day first, a day's rulings in the file's order. Throws on an entry whose shape has moved. */
export async function readRulings(entries: AsyncIterable<Record<string, unknown>>): Promise<RulingsFeed> {
  const cards = new Map<string, CardRuling[]>();
  let rulings = 0;
  let notWizards = 0;
  for await (const e of entries) {
    const { oracle_id: id, source, published_at: date, comment } = e;
    if (typeof source !== "string") throw new Error(`rulings: an entry has no source: ${JSON.stringify(e).slice(0, 300)}`);
    if (source !== "wotc") { notWizards++; continue; }
    if (typeof id !== "string" || !UUID_RE.test(id) || typeof date !== "string" || !DAY_RE.test(date) || typeof comment !== "string") {
      throw new Error(`rulings: an entry's shape has moved: ${JSON.stringify(e).slice(0, 300)}`);
    }
    const text = comment.trim();
    if (text === "") continue;
    const list = cards.get(id.toLowerCase()) ?? [];
    if (list.some((r) => r.date === date && r.text === text)) continue;
    list.push({ date, text });
    cards.set(id.toLowerCase(), list);
    rulings++;
  }
  for (const list of cards.values()) list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { cards, rulings, notWizards };
}

export async function fetchRulings(): Promise<RulingsFeed> {
  return readRulings(streamBulkEntries(await fetchBulkIndex("rulings")));
}

/** Whether the table exists: a run can reach a database before its migration does. */
export async function rulingsTableExists(): Promise<boolean> {
  const { rows } = await db.execute<{ ok: boolean }>(sql`select to_regclass('public.card_rulings') is not null as ok`);
  return rows[0]?.ok === true;
}

/**
 * Makes the table match the file, in one transaction: only the cards whose rulings changed are written, and a card the
 * file no longer lists is removed. Refuses a file that has collapsed, so a bad day at the source never empties the table.
 */
export async function saveRulings({ cards }: Pick<RulingsFeed, "cards">): Promise<{ changed: number; removed: number }> {
  if (cards.size < MIN_CARDS) throw new Error(`rulings: only ${cards.size} cards in the file; nothing saved`);
  const rows = [...cards].map(([oracleId, rulings]) => ({ oracleId, rulings }));
  return db.transaction(async (tx) => {
    const [{ saved }] = await tx.select({ saved: sql<number>`count(*)::int` }).from(cardRulings);
    if (cards.size < saved * KEEP_SHARE) throw new Error(`rulings: ${cards.size} cards in the file against ${saved} saved; nothing saved`);
    let changed = 0;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const written = await tx.insert(cardRulings).values(rows.slice(i, i + BATCH_SIZE)).onConflictDoUpdate({
        target: cardRulings.oracleId,
        set: { rulings: sql`excluded.rulings` },
        setWhere: sql`${cardRulings.rulings} is distinct from excluded.rulings`,
      }).returning({ oracleId: cardRulings.oracleId });
      changed += written.length;
    }
    // One JSON parameter: a list this long would pass Postgres's limit on bound values.
    const removed = await tx.delete(cardRulings)
      .where(sql`${cardRulings.oracleId} not in (select value::uuid from jsonb_array_elements_text(${JSON.stringify([...cards.keys()])}::jsonb))`)
      .returning({ oracleId: cardRulings.oracleId });
    return { changed, removed: removed.length };
  });
}
