import { sql } from "drizzle-orm";
import { db } from "../../db";

/**
 * The player's HAND layer over token ownership (task 8.12, Hugh 2026-12-08). `token_ownership` and
 * `token_printing_holdings` are what uploads and precon adds say; `token_hand_counts` and `token_hand_printings`
 * are what the player set by hand, and they WIN: a token's effective count is its hand row when one exists, else its
 * ownership row, and a printing's is its hand row, else the sum of its holdings. Zero in the hand layer is an
 * unmark: not owned, whatever an upload or a precon says, and no upload, Sync or precon revert ever writes the hand
 * tables, so a hand count survives them all. This file and `ownership.ts` are the only code that uses the four tables as Drizzle tables
 * (`hand-guard.test.ts`); `read.ts`'s held-by-deck query reads them in SQL and must keep the same effective rule. The marks
 * below read, then write: every caller holds the player's advisory lock (`joins.ts`), which is what makes them safe.
 *
 * FOIL (token foil, 2026-12-11). A printing's hand rows are one per finish (`token_hand_printings.finish`), and each
 * finish is read on its own: nonfoil is its hand row, else the upload and precon sum; foil is its hand row, else 0 (an
 * upload never says foil). So a foil-only hand row never hides an upload's nonfoil sum, and a nonfoil row never hides
 * a foil one. Copies held foil with no printing named are `token_hand_counts.foil_quantity`. Unmark zeroes both.
 */

type Exec = Pick<typeof db, "execute">;

/** The token's effective total: the hand row, else the ownership row, else 0. */
async function effectiveTotal(runner: Exec, userId: string, tokenOracleId: string): Promise<number> {
  const { rows } = await runner.execute<{ total: number }>(sql`
    select coalesce(
      (select hc.quantity from token_hand_counts hc where hc.user_id = ${userId} and hc.token_oracle_id = ${tokenOracleId}::uuid),
      (select o.quantity from token_ownership o where o.user_id = ${userId} and o.token_oracle_id = ${tokenOracleId}::uuid),
      0)::int as total`);
  return rows[0]?.total ?? 0;
}

/**
 * The player's own `I have one`: a hand count of 1 for a token no layer holds. A token already owned (any source) is
 * left as it is, and a hand zero is raised to 1. Never writes the read marker.
 */
export async function markTokenOwned(userId: string, tokenOracleId: string, runner: Exec = db): Promise<void> {
  if ((await effectiveTotal(runner, userId, tokenOracleId)) > 0) return;
  await runner.execute(sql`
    insert into token_hand_counts (user_id, token_oracle_id, quantity)
    values (${userId}, ${tokenOracleId}::uuid, 1)
    on conflict (user_id, token_oracle_id) do update set quantity = 1, foil_quantity = 0, updated_at = now()`);
}

/**
 * Unmarks a token whatever holds it (upload, precon or hand): its hand total goes to 0, and so does the hand count of
 * every printing of it that any layer holds, in BOTH finishes, and its unnamed foil count (a later `I have one` is 1 nonfoil;
 * the old foil is not remembered). Nothing is deleted from the upload or precon layers; the hand zero
 * masks them, and a later upload leaves it at 0 until the player raises it by hand. A token nothing holds is left
 * alone, so a stale unmark never masks a future upload.
 */
export async function unmarkTokenOwned(userId: string, tokenOracleId: string, runner: Exec = db): Promise<void> {
  if ((await effectiveTotal(runner, userId, tokenOracleId)) === 0) return;
  await readAfterUnmark(runner, userId, [tokenOracleId]);
  await runner.execute(sql`
    insert into token_hand_counts (user_id, token_oracle_id, quantity)
    values (${userId}, ${tokenOracleId}::uuid, 0)
    on conflict (user_id, token_oracle_id) do update set quantity = 0, foil_quantity = 0, updated_at = now()`);
  await runner.execute(sql`
    insert into token_hand_printings (user_id, token_printing_id, finish, quantity)
    select ${userId}, tp.scryfall_id, 'nonfoil', 0 from token_printings tp
    where tp.token_oracle_id = ${tokenOracleId}::uuid
      and exists (select 1 from token_printing_holdings h where h.user_id = ${userId} and h.token_printing_id = tp.scryfall_id)
    on conflict (user_id, token_printing_id, finish) do update set quantity = 0, updated_at = now()`);
  await runner.execute(sql`
    update token_hand_printings set quantity = 0, updated_at = now()
    where user_id = ${userId} and quantity > 0
      and token_printing_id in (select tp.scryfall_id from token_printings tp where tp.token_oracle_id = ${tokenOracleId}::uuid)`);
}

/**
 * An unmark of a token an ownership row held (a precon add on an account no upload has read) records the read marker in
 * the same transaction: the player has now looked at their tokens, and without it the zeroed token would read as unknown
 * instead of not owned. A token held by hand alone writes nothing: one hand mark never says the rest were read.
 */
export async function readAfterUnmark(runner: Exec, userId: string, tokenOracleIds: readonly string[]): Promise<void> {
  if (tokenOracleIds.length === 0) return;
  await runner.execute(sql`
    insert into token_reads (user_id)
    select ${userId} where exists (select 1 from token_ownership o
      where o.user_id = ${userId} and o.token_oracle_id = any(${sql.param([...tokenOracleIds])}::uuid[]))
    on conflict (user_id) do nothing`);
}

/** The effective total of each token named: the hand row, else the ownership row, else 0. */
export async function effectiveTotals(runner: Exec, userId: string, tokenIds: readonly string[]): Promise<Map<string, number>> {
  if (tokenIds.length === 0) return new Map();
  const { rows } = await runner.execute<{ id: string; total: number }>(sql`
    select t.id, coalesce(
      (select hc.quantity from token_hand_counts hc where hc.user_id = ${userId} and hc.token_oracle_id = t.id),
      (select o.quantity from token_ownership o where o.user_id = ${userId} and o.token_oracle_id = t.id),
      0)::int as total
    from unnest(${sql.param([...tokenIds])}::uuid[]) as t(id)`);
  return new Map(rows.map((r) => [r.id, r.total]));
}

/** The STORED copies of each token held foil with no printing named (`foil_quantity`, raw: a reader holds it to the total); absent when no hand row. */
export async function unnamedFoils(runner: Exec, userId: string, tokenIds: readonly string[]): Promise<Map<string, number>> {
  if (tokenIds.length === 0) return new Map();
  const { rows } = await runner.execute<{ id: string; foil: number }>(sql`
    select hc.token_oracle_id as id, hc.foil_quantity::int as foil
    from token_hand_counts hc
    where hc.user_id = ${userId} and hc.token_oracle_id = any(${sql.param([...tokenIds])}::uuid[])`);
  return new Map(rows.map((r) => [r.id, r.foil]));
}

/**
 * One token the player effectively holds: its total (above 0), when that figure was last written, and how many of
 * those copies are foil (the unnamed foil count plus every foil printing row; absent when none).
 */
export type HeldTokenTotal = { tokenOracleId: string; total: number; updatedAt: Date; foil: number; unnamedFoil?: number };

/**
 * Every token the player effectively holds (the `/collection` list's token rows): the hand row where there is one,
 * else the ownership row, and a hand zero (an unmark) or no row at all is not held. One statement, so the list never
 * reads a total from one layer and the figure's date from another.
 */
export async function heldTokenTotals(runner: Exec, userId: string): Promise<HeldTokenTotal[]> {
  const { rows } = await runner.execute<{ tokenOracleId: string; total: number; updatedAt: string | Date; foil: number; unnamedFoil: number }>(sql`
    select hc.token_oracle_id as "tokenOracleId", hc.quantity::int as total, hc.updated_at as "updatedAt",
      least(hc.foil_quantity, hc.quantity)::int as "unnamedFoil",
      (least(hc.foil_quantity, hc.quantity) + coalesce((
        select sum(hp.quantity) from token_hand_printings hp join token_printings tp on tp.scryfall_id = hp.token_printing_id
        where hp.user_id = ${userId} and hp.finish = 'foil' and tp.token_oracle_id = hc.token_oracle_id), 0))::int as foil
    from token_hand_counts hc where hc.user_id = ${userId} and hc.quantity > 0
    union all
    select o.token_oracle_id, o.quantity::int, o.updated_at, 0, coalesce((
        select sum(hp.quantity) from token_hand_printings hp join token_printings tp on tp.scryfall_id = hp.token_printing_id
        where hp.user_id = ${userId} and hp.finish = 'foil' and tp.token_oracle_id = o.token_oracle_id), 0)::int
    from token_ownership o where o.user_id = ${userId} and o.quantity > 0
      and not exists (select 1 from token_hand_counts hc where hc.user_id = ${userId} and hc.token_oracle_id = o.token_oracle_id)`);
  return rows.map((r) => ({ tokenOracleId: r.tokenOracleId, total: r.total, updatedAt: new Date(r.updatedAt), foil: Math.min(r.foil, r.total), unnamedFoil: r.unnamedFoil ?? 0 }));
}

/** The printings of these tokens that carry a hand ZERO: an unmark's mark on each printing it held. */
export async function handZeroPrintings(runner: Exec, userId: string, tokenIds: readonly string[]): Promise<{ tokenOracleId: string; tokenPrintingId: string }[]> {
  if (tokenIds.length === 0) return [];
  const { rows } = await runner.execute<{ tokenOracleId: string; tokenPrintingId: string }>(sql`
    select tp.token_oracle_id as "tokenOracleId", tp.scryfall_id as "tokenPrintingId"
    from token_hand_printings hp join token_printings tp on tp.scryfall_id = hp.token_printing_id
    where hp.user_id = ${userId} and hp.quantity = 0 and hp.finish = 'nonfoil' and tp.token_oracle_id = any(${sql.param([...tokenIds])}::uuid[])`);
  return rows;
}

/**
 * One hand row of a token's: its total (`tokenPrintingId` null), its unnamed foil count (null with `finish: "foil"`), or one
 * printing's count in one finish (`finish` absent is nonfoil). `before` and `after` are the HAND layer's values, null for no
 * hand row, which is what a revert puts back (History's `token_rows`).
 */
export type HandRow = { tokenOracleId: string; tokenPrintingId: string | null; finish?: "foil"; before: number | null; after: number | null };
/** `onlyIfCurrent` (a revert) skips the row when the hand layer no longer holds the value the entry wrote, so a later edit stands. */
export type HandSet = { tokenOracleId: string; tokenPrintingId: string | null; finish?: "foil"; quantity: number | null; onlyIfCurrent?: number | null };

/**
 * Sets hand rows (null deletes the row) and returns each one that changed, with the value it had. The caller holds the
 * player's lock. An edit and a revert both come through here, so the inverse of a write is the same write. The unnamed foil
 * count lives on the token's count row: setting it never creates that row (a total is written first), and null sets it to 0.
 */
export async function setHandRows(runner: Exec, userId: string, sets: readonly HandSet[]): Promise<HandRow[]> {
  const out: HandRow[] = [];
  for (const s of sets) {
    const finish = s.finish ?? "nonfoil";
    const unnamed = s.tokenPrintingId === null && s.finish === "foil";
    const { rows } = s.tokenPrintingId === null
      ? await runner.execute<{ quantity: number }>(unnamed
        ? sql`select foil_quantity as quantity from token_hand_counts where user_id = ${userId} and token_oracle_id = ${s.tokenOracleId}::uuid`
        : sql`select quantity from token_hand_counts where user_id = ${userId} and token_oracle_id = ${s.tokenOracleId}::uuid`)
      : await runner.execute<{ quantity: number }>(sql`select quantity from token_hand_printings where user_id = ${userId} and token_printing_id = ${s.tokenPrintingId}::uuid and finish = ${finish}`);
    // The unnamed foil lives on the count row: with none there is nothing to set, and nothing to record.
    if (unnamed && rows.length === 0) continue;
    const before = rows[0]?.quantity ?? null;
    if (unnamed ? (before ?? 0) === (s.quantity ?? 0) : before === s.quantity) continue;
    if (s.onlyIfCurrent !== undefined && before !== s.onlyIfCurrent) continue;
    if (unnamed) {
      await runner.execute(sql`update token_hand_counts set foil_quantity = ${s.quantity ?? 0}, updated_at = now() where user_id = ${userId} and token_oracle_id = ${s.tokenOracleId}::uuid`);
    } else if (s.tokenPrintingId === null) {
      if (s.quantity === null) await runner.execute(sql`delete from token_hand_counts where user_id = ${userId} and token_oracle_id = ${s.tokenOracleId}::uuid`);
      else await runner.execute(sql`
        insert into token_hand_counts (user_id, token_oracle_id, quantity) values (${userId}, ${s.tokenOracleId}::uuid, ${s.quantity})
        on conflict (user_id, token_oracle_id) do update set quantity = ${s.quantity}, updated_at = now()`);
    } else if (s.quantity === null) {
      await runner.execute(sql`delete from token_hand_printings where user_id = ${userId} and token_printing_id = ${s.tokenPrintingId}::uuid and finish = ${finish}`);
    } else {
      await runner.execute(sql`
        insert into token_hand_printings (user_id, token_printing_id, finish, quantity) values (${userId}, ${s.tokenPrintingId}::uuid, ${finish}, ${s.quantity})
        on conflict (user_id, token_printing_id, finish) do update set quantity = ${s.quantity}, updated_at = now()`);
    }
    out.push({ tokenOracleId: s.tokenOracleId, tokenPrintingId: s.tokenPrintingId, ...(s.finish ? { finish: s.finish } : {}), before, after: s.quantity });
  }
  return out;
}

/** One printing the player effectively holds in one finish, with its effective count. */
export type EffectivePrinting = { tokenOracleId: string; tokenPrintingId: string; finish: "nonfoil" | "foil"; quantity: number };

/**
 * The printings the player effectively holds, one row per finish (count above 0). Each finish reads on its own: nonfoil
 * is its hand row, else the sum of the upload and precon holdings; foil is its hand row alone (an upload never says foil).
 * Scoped to the printings of `tokenIds`, or to the named `printingIds`.
 */
export async function effectivePrintings(
  runner: Exec,
  userId: string,
  scope: { tokenIds: readonly string[] } | { printingIds: readonly string[] },
): Promise<EffectivePrinting[]> {
  const where = "tokenIds" in scope
    ? sql`tp.token_oracle_id = any(${sql.param([...scope.tokenIds])}::uuid[])`
    : sql`tp.scryfall_id = any(${sql.param([...scope.printingIds])}::uuid[])`;
  const { rows } = await runner.execute<EffectivePrinting>(sql`
    select tp.token_oracle_id as "tokenOracleId", tp.scryfall_id as "tokenPrintingId", f.finish,
      coalesce(hp.quantity, case when f.finish = 'nonfoil' then h.total end)::int as quantity
    from token_printings tp
    cross join (values ('nonfoil'), ('foil')) as f(finish)
    left join token_hand_printings hp on hp.user_id = ${userId} and hp.token_printing_id = tp.scryfall_id and hp.finish = f.finish
    left join (select token_printing_id, sum(quantity) as total from token_printing_holdings
      where user_id = ${userId}
        and token_printing_id in (select tp.scryfall_id from token_printings tp where ${where})
      group by token_printing_id) h on h.token_printing_id = tp.scryfall_id
    where ${where} and coalesce(hp.quantity, case when f.finish = 'nonfoil' then h.total end) > 0
      -- A hand zero on the token (an unmark) hides every printing of it, one a later upload added included.
      and not exists (select 1 from token_hand_counts hc
        where hc.user_id = ${userId} and hc.token_oracle_id = tp.token_oracle_id and hc.quantity = 0)`);
  return rows;
}
