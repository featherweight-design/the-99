import { sql } from "drizzle-orm";
import { db } from "../../db";
import { moveSocialPrintingsIn } from "../social/move-printing";
import { SCRYFALL_HEADERS } from "./http";
import type { PrintingRow } from "./transform-printings";

/** A foreign-language record, and the English one with the same card, set and collector number. */
export type LanguageDuplicate = { duplicate: string; english: string };

/** What says two records are the same printing. */
type Numbered = Pick<PrintingRow, "scryfallId" | "oracleId" | "setCode" | "collectorNumber">;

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
  private readonly inBulk = new Set<string>();
  private held: PrintingRow[] = [];

  /** The row to write now, or null for one held until `finish`. An entry naming no language reads as English. */
  add(row: PrintingRow, lang: unknown): PrintingRow | null {
    this.inBulk.add(row.scryfallId);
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

  /**
   * The stored rows that may be foreign duplicates the bulk has dropped: not in the bulk just read, while an
   * English record of the same number is. The 80 of 2026-11-12 are these. Scryfall took the Japanese records out
   * of `default_cards` again, so no bulk pairs them, and an ingest that only upserts kept them for good.
   * Only candidates: `printings` holds no language, and an English record reissued under a new id looks the same,
   * so `onlyForeign` settles which go. A row with no English record in the bulk is never one, so this never takes
   * a card's one printing.
   */
  withdrawn(stored: Numbered[]): (LanguageDuplicate & { setCode: string })[] {
    return stored.flatMap((row) => {
      const english = this.english.get(keyOf(row));
      return english === undefined || this.inBulk.has(row.scryfallId) ? []
        : [{ duplicate: row.scryfallId, english, setCode: row.setCode }];
    });
  }
}

/** The stored printings that share their card, set and number with another: a handful, or none. */
export async function storedSharingNumber(): Promise<Numbered[]> {
  const { rows } = await db.execute(sql`
    select p.scryfall_id as "scryfallId", p.oracle_id as "oracleId", p.set_code as "setCode", p.collector_number as "collectorNumber"
      from printings p
     where exists (
       select 1 from printings q
        where q.oracle_id = p.oracle_id and q.set_code = p.set_code
          and q.collector_number = p.collector_number and q.scryfall_id <> p.scryfall_id)`);
  return rows as Numbered[];
}

/** Scryfall's cap on one `/cards/collection` request, and the pause it asks for between two. */
const LOOKUP = 75;
const LOOKUP_PAUSE_MS = 500;

/**
 * The pairs whose duplicate Scryfall itself says is not English. An English record reissued under a new id stays
 * stored: precons, price history and scans still name the old one. So does an id Scryfall no longer knows.
 * Those kept are asked about again on each run; with no candidates, no request is made.
 *
 * This is the printings ingest's one live read, outside the shared artifact, since the bulk no longer names these ids.
 * A lookup that fails keeps its rows, says so in the run summary and never fails the ingest, whose printings are
 * already written: the next run settles them, and until then that database shows the number twice, as it did.
 */
export async function onlyForeign<T extends LanguageDuplicate>(pairs: T[]): Promise<T[]> {
  const foreign = new Set<string>();
  for (let i = 0; i < pairs.length; i += LOOKUP) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, LOOKUP_PAUSE_MS));
    try {
      const res = await fetch("https://api.scryfall.com/cards/collection", {
        method: "POST",
        headers: { ...SCRYFALL_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: pairs.slice(i, i + LOOKUP).map((p) => ({ id: p.duplicate })) }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`cards/collection ${res.status}`);
      const { data } = (await res.json()) as { data: { id: string; lang?: unknown }[] };
      for (const card of data) if (typeof card.lang === "string" && card.lang !== "en") foreign.add(card.id);
    } catch (error) {
      // To stdout, which the refresh pipes into its summary.
      console.log(`Could not read the language of ${pairs.length - i} withdrawn printings, so they stay stored: ${String(error)}`);
      break;
    }
  }
  return pairs.filter((p) => foreign.has(p.duplicate));
}

const keyOf = (r: Numbered) => `${r.oracleId}|${r.setCode}|${r.collectorNumber}`;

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
 * It deletes only ids whose number this run's own bulk holds in English, and only while that English record is
 * in the table, so a short or failed read can never remove a card's one printing.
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
      // These two, and a trade's card below, carry no foreign key, so an upload naming the foreign copy, an
      // undo or a write that raced this one can store the id after its row is gone. Every run whose bulk pairs the two heals them; a
      // withdrawn record's leftovers read like any other id the catalog lacks.
      await tx.execute(sql`with p as (${paired})
        update collection_items t set scryfall_id = p.english from p where t.scryfall_id = p.duplicate`);
      await tx.execute(sql`with p as (${paired})
        update lore_pieces t set scryfall_id = p.english from p where t.scryfall_id = p.duplicate`);
      await tx.execute(sql`with p as (${stored})
        update wishlist_items t set scryfall_id = p.english, price_at_add_cents = null, price_noticed_at = null
          from p where t.scryfall_id = p.duplicate`);
      await moveSocialPrintingsIn(tx, { paired, stored });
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
