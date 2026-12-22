import { sql } from "drizzle-orm";
import { db } from "../../db";
import type { PrintingRow } from "./transform-printings";

/** A foreign-language record, and the English one with the same card, set and collector number. */
export type LanguageDuplicate = { duplicate: string; english: string };

const CHUNK = 500;

/**
 * One printing per card, set and collector number, in English when there is one (Hugh, 2026-12-21).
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
 * What names one moves to its English twin first, in the same transaction: a wishlist line's printing, a
 * profile's face, a precon's card and a lore piece's picture. The first three would otherwise go null, and
 * a wishlist line would quietly become "any printing". The rest needs no move: prices cascade and belong to
 * the duplicate, and a holding matches its set page by set and number, as a copy in any other language does.
 *
 * It deletes only ids this run's own bulk paired with an English record, and only while that record is in
 * the table, so a short or failed read can never remove a card's one printing.
 */
export async function removeLanguageDuplicates(pairs: LanguageDuplicate[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < pairs.length; i += CHUNK) {
    const values = sql.join(
      pairs.slice(i, i + CHUNK).map((p) => sql`(${p.duplicate}::uuid, ${p.english}::uuid)`),
      sql`, `,
    );
    // Only pairs whose two rows are both stored: on an ordinary day that is none, and every write is a no-op.
    const pairsCte = sql`
      pairs as (
        select v.duplicate, v.english
          from (values ${values}) as v(duplicate, english)
          join printings d on d.scryfall_id = v.duplicate
          join printings e on e.scryfall_id = v.english
      )`;
    removed += await db.transaction(async (tx) => {
      await tx.execute(sql`with ${pairsCte}
        update wishlist_items w set scryfall_id = p.english from pairs p where w.scryfall_id = p.duplicate`);
      await tx.execute(sql`with ${pairsCte}
        update social_profiles s set commander_printing_id = p.english from pairs p where s.commander_printing_id = p.duplicate`);
      await tx.execute(sql`with ${pairsCte}
        update precon_cards c set scryfall_id = p.english from pairs p where c.scryfall_id = p.duplicate`);
      await tx.execute(sql`with ${pairsCte}
        update lore_pieces l set scryfall_id = p.english from pairs p where l.scryfall_id = p.duplicate`);
      const gone = await tx.execute(sql`with ${pairsCte}
        delete from printings x using pairs p where x.scryfall_id = p.duplicate returning x.scryfall_id`);
      return gone.rows.length;
    });
  }
  return removed;
}
