/**
 * The social half of dropping a duplicate printing (`src/lib/scryfall/one-language.ts`): a trade's card and a
 * profile's face that name the foreign copy take its English twin. Runs inside that caller's transaction, as the
 * account purge's social half does, and lives here because every social table is read and written only from
 * `src/lib/social/` (`check:social-reads`). It reads no player's row out: a printing id is swapped where it stands.
 */
import { sql, type SQL } from "drizzle-orm";
import type { db } from "../../db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Both arguments select `(duplicate, english)` pairs. `paired` needs only the English row in the catalog: a trade's
 * card has no foreign key, so it can name a duplicate already deleted. `stored` needs the duplicate there too.
 */
export async function moveSocialPrintingsIn(tx: Tx, { paired, stored }: { paired: SQL; stored: SQL }): Promise<void> {
  await tx.execute(sql`with p as (${paired})
    update trade_cards t set scryfall_id = p.english from p where t.scryfall_id = p.duplicate`);
  await tx.execute(sql`with p as (${stored})
    update social_profiles t set commander_printing_id = p.english from p where t.commander_printing_id = p.duplicate`);
}
