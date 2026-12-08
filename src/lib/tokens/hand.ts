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
    on conflict (user_id, token_oracle_id) do update set quantity = 1, updated_at = now()`);
}

/**
 * Unmarks a token whatever holds it (upload, precon or hand): its hand total goes to 0, and so does the hand count of
 * every printing of it that any layer holds. Nothing is deleted from the upload or precon layers; the hand zero
 * masks them, and a later upload leaves it at 0 until the player raises it by hand. A token nothing holds is left
 * alone, so a stale unmark never masks a future upload.
 */
export async function unmarkTokenOwned(userId: string, tokenOracleId: string, runner: Exec = db): Promise<void> {
  if ((await effectiveTotal(runner, userId, tokenOracleId)) === 0) return;
  await runner.execute(sql`
    insert into token_hand_counts (user_id, token_oracle_id, quantity)
    values (${userId}, ${tokenOracleId}::uuid, 0)
    on conflict (user_id, token_oracle_id) do update set quantity = 0, updated_at = now()`);
  await runner.execute(sql`
    insert into token_hand_printings (user_id, token_printing_id, quantity)
    select ${userId}, tp.scryfall_id, 0 from token_printings tp
    where tp.token_oracle_id = ${tokenOracleId}::uuid
      and exists (select 1 from token_printing_holdings h where h.user_id = ${userId} and h.token_printing_id = tp.scryfall_id)
    on conflict (user_id, token_printing_id) do update set quantity = 0, updated_at = now()`);
  await runner.execute(sql`
    update token_hand_printings set quantity = 0, updated_at = now()
    where user_id = ${userId} and quantity > 0
      and token_printing_id in (select tp.scryfall_id from token_printings tp where tp.token_oracle_id = ${tokenOracleId}::uuid)`);
}

/** One printing the player effectively holds, with its effective count. */
export type EffectivePrinting = { tokenOracleId: string; tokenPrintingId: string; quantity: number };

/**
 * The printings the player effectively holds (count above 0): the hand row where there is one, else the sum of the
 * upload and precon holdings. Scoped to the printings of `tokenIds`, or to the named `printingIds`.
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
    select tp.token_oracle_id as "tokenOracleId", tp.scryfall_id as "tokenPrintingId",
      coalesce(hp.quantity, h.total)::int as quantity
    from token_printings tp
    left join token_hand_printings hp on hp.user_id = ${userId} and hp.token_printing_id = tp.scryfall_id
    left join (select token_printing_id, sum(quantity) as total from token_printing_holdings
      where user_id = ${userId}
        and token_printing_id in (select tp.scryfall_id from token_printings tp where ${where})
      group by token_printing_id) h on h.token_printing_id = tp.scryfall_id
    where ${where} and coalesce(hp.quantity, h.total) > 0
      -- A hand zero on the token (an unmark) hides every printing of it, one a later upload added included.
      and not exists (select 1 from token_hand_counts hc
        where hc.user_id = ${userId} and hc.token_oracle_id = tp.token_oracle_id and hc.quantity = 0)`);
  return rows;
}
