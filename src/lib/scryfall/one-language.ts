import { sql } from "drizzle-orm";
import { db } from "../../db";
import type { PrintingRow } from "./transform-printings";

/** A foreign-language record, and the English one with the same card, set and collector number. */
export type LanguageDuplicate = { duplicate: string; english: string };

const CHUNK = 500;

/**
 * A foreign record never stands beside an English one with the same card, set and collector number (Hugh, 2026-12-21).
 *
 * `default_cards` promises "every card object in English, or the printed language if the card is only
 * available in one language", and the refresh of 2026-11-12 broke it: 80 Japan Showcase numbers in six
 * sets arrived in Japanese beside their English record, and each set page drew the number twice.
 * So the ingest settles it. English rows pass straight through; a foreign row is held until the whole
 * bulk has been read, because its English twin can come after it, and is kept only when none came
 * (a Mystical Archive alternate art exists in Japanese alone).
 */
export class OneLanguage {
  private readonly english = new Map<string, string>();
  private held: PrintingRow[] = [];

  /** The row to write now, or null for one held until `finish`. An entry naming no language reads as English. */
  add(row: PrintingRow, lang: unknown): PrintingRow | null {
    if (typeof lang === "string" && lang !== "en") {
      this.held.push(row);
      return null;
    }
    this.english.set(keyOf(row), row.scryfallId);
    return row;
  }

  /** After the last entry: the held rows with no English twin, and the ones that have one. */
  finish(): { keep: PrintingRow[]; duplicates: LanguageDuplicate[] } {
    const keep: PrintingRow[] = [];
    const duplicates: LanguageDuplicate[] = [];
    for (const row of this.held) {
      const english = this.english.get(keyOf(row));
      if (english === undefined) keep.push(row);
      else duplicates.push({ duplicate: row.scryfallId, english });
    }
    this.held = [];
    return { keep, duplicates };
  }
}

const keyOf = (r: PrintingRow) => `${r.oracleId}|${r.setCode}|${r.collectorNumber}`;

/**
 * Deletes the duplicates an earlier refresh stored, and answers how many went.
 *
 * What names one moves to its English twin first, in the same transaction, so nothing a player saved is lost:
 * a holding (the wishlist's held count and the face picker match it by id), a trade's card, a wishlist line,
 * a profile's face and a lore piece's picture. A wishlist line's price baseline clears with the move, as
 * `setWishlistPrinting` clears it, or the English card's price would read as a drop from the other one's; the
 * price job fills it again. `precon_cards` is not moved: the precons ingest rewrites it whole from the feed's own
 * ids. Prices cascade, and `scan_index` rows are left, since a scan already ignores an id the catalog lacks.
 *
 * It deletes only ids this run's own bulk paired with an English record, and only while that record is in
 * the table, so a short or failed read can never remove a card's one printing. The other side of that: a
 * duplicate Scryfall withdraws before a run has paired it stays stored, as any withdrawn printing does.
 */
export async function removeLanguageDuplicates(pairs: LanguageDuplicate[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < pairs.length; i += CHUNK) {
    const values = sql.join(
      pairs.slice(i, i + CHUNK).map((p) => sql`(${p.duplicate}::uuid, ${p.english}::uuid)`),
      sql`, `,
    );
    const paired = sql`
      select v.duplicate, v.english
        from (values ${values}) as v(duplicate, english)
        join printings e on e.scryfall_id = v.english`;
    // The duplicate itself still in the table: on an ordinary day that is none, and these writes are no-ops.
    const stored = sql`${paired} join printings d on d.scryfall_id = v.duplicate`;
    removed += await db.transaction(async (tx) => {
      // Locked first, so a pick of the duplicate made meanwhile waits on its foreign key and is refused
      // rather than landing after the move and going null with the delete.
      await tx.execute(sql`${stored} for update of d`);
      // These three carry no foreign key, so an upload naming the foreign copy, an undo or a write that
      // raced this one can store the id after its row is gone. Every run heals them, not only the first.
      await tx.execute(sql`with p as (${paired})
        update collection_items t set scryfall_id = p.english from p where t.scryfall_id = p.duplicate`);
      await tx.execute(sql`with p as (${paired})
        update trade_cards t set scryfall_id = p.english from p where t.scryfall_id = p.duplicate`);
      await tx.execute(sql`with p as (${paired})
        update lore_pieces t set scryfall_id = p.english from p where t.scryfall_id = p.duplicate`);
      await tx.execute(sql`with p as (${stored})
        update wishlist_items t set scryfall_id = p.english, price_at_add_cents = null, price_noticed_at = null
          from p where t.scryfall_id = p.duplicate`);
      await tx.execute(sql`with p as (${stored})
        update social_profiles t set commander_printing_id = p.english from p where t.commander_printing_id = p.duplicate`);
      // The duplicate ties its twin for representative, so it may hold the mark. Handed over here, the set is
      // never without one, even if the run dies before the representative pass.
      await tx.execute(sql`with p as (${stored})
        update printings t set is_representative = true from p join printings d on d.scryfall_id = p.duplicate
         where t.scryfall_id = p.english and d.is_representative`);
      const gone = await tx.execute(sql`with p as (${stored})
        delete from printings t using p where t.scryfall_id = p.duplicate returning t.scryfall_id`);
      return gone.rows.length;
    });
  }
  return removed;
}
