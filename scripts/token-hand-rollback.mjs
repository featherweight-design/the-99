// token-hand-rollback: undoes migration 0296's token hand layer (task 8.12, PR 2).
//
// WHAT IT DOES: re-inserts every hand total as a `manual` ownership row (quantity above 0 only; a hand zero has no
// ownership row to restore, so an unmark made after 0296 is lost: the token reads as the upload or precon rows say).
// A hand total over a token an upload or precon row already holds is left alone (the primary key keeps the existing
// row). It never deletes the hand tables; drop them with the schema rollback.
//
// DRY RUN BY DEFAULT: prints what it would insert. `--apply` writes, and refuses production, staging and local-dev
// (`assertScratchBranch`) before its first write. Pass the database as DATABASE_URL of a scratch branch.
//
//   DATABASE_URL=<scratch branch url> node scripts/token-hand-rollback.mjs [--apply]
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./lib/env.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const apply = process.argv.includes("--apply");
const { DATABASE_URL } = requireEnv(["DATABASE_URL"]);
const sql = neon(DATABASE_URL);

const [{ branch }] = await sql`select current_setting('neon.branch_id', true) as branch`;
const rows = await sql`
  select hc.user_id, hc.token_oracle_id, hc.quantity
  from token_hand_counts hc
  where hc.quantity > 0
    and not exists (select 1 from token_ownership o where o.user_id = hc.user_id and o.token_oracle_id = hc.token_oracle_id)`;
const zeros = await sql`select count(*)::int as n from token_hand_counts where quantity = 0`;
console.log(`branch ${branch ?? "unknown"}: ${rows.length} hand total(s) to restore as manual rows; ${zeros[0].n} hand zero(s) cannot be restored.`);

if (!apply) {
  console.log("dry run: nothing written. Pass --apply on a scratch branch to write.");
  process.exit(0);
}
assertScratchBranch(branch, "token-hand-rollback");
const inserted = await sql`
  insert into token_ownership (user_id, token_oracle_id, quantity, source)
  select hc.user_id, hc.token_oracle_id, hc.quantity, 'manual' from token_hand_counts hc
  where hc.quantity > 0
    and not exists (select 1 from token_ownership o where o.user_id = hc.user_id and o.token_oracle_id = hc.token_oracle_id)
  on conflict do nothing
  returning 1`;
console.log(`restored ${inserted.length} manual row(s).`);
