// demo:align: put the demo's three drawn decks on a fixture scratch back to the rows the committed demo file draws.
//
// `pnpm fixtures:about` fills its decks from the live catalog, so a fixture built weeks after the paid `demo:generate` run holds a
// few other cards, and `demo:export --merge` refuses it (`cardSetDrift`). This writes the file's own rows over them, after which
// the merges that read only a deck (`brackets`, `guided`) can run. It does not move the collection, so `--merge=cardDetails`
// still refuses when the collection window has drifted.
//
//   DEMO_DATABASE_URL='<the fixture scratch branch>' pnpm demo:align
//
// It WRITES `deck_cards` of the fixture's own decks (`ABOUT_DECK_IDS`) and nothing else, and refuses production, staging and
// local-dev by `neon.branch_id` (`assertScratchBranch`) before the first write.
import { neon } from "@neondatabase/serverless";
import { projected } from "../src/lib/demo/projected";
import { ABOUT_DECK_IDS } from "./lib/fictional-fixture/rng";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";

const url = process.env.DEMO_DATABASE_URL?.trim();
if (!url) throw new Error("demo:align: set DEMO_DATABASE_URL in this shell to the fixture scratch branch's connection string.");
const sql = neon(url);
const [{ branch }] = (await sql`select current_setting('neon.branch_id', true) as branch`) as { branch: string | null }[];
assertScratchBranch(branch, "demo:align");
const file = projected();
if (!file) throw new Error("demo:align: the committed demo file is not format 2.");

for (const role of ["played", "over", "under"] as const) {
  const id = ABOUT_DECK_IDS[role];
  const rows = file.decks[role].cards.map((c) => ({ oracle_id: c.oracleId, quantity: c.quantity }));
  const [gone, put] = (await sql.transaction([
    sql`delete from deck_cards where deck_id = ${id}::uuid and oracle_id <> all(${rows.map((r) => r.oracle_id)}::uuid[]) returning oracle_id`,
    sql`insert into deck_cards (deck_id, oracle_id, quantity)
        select ${id}::uuid, r.oracle_id, r.quantity from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as r(oracle_id uuid, quantity int)
        on conflict (deck_id, oracle_id) do update set quantity = excluded.quantity where deck_cards.quantity <> excluded.quantity
        returning oracle_id`,
  ])) as [unknown[], unknown[]];
  console.log(`${role}: ${gone.length} row(s) taken out, ${put.length} put back`);
}
