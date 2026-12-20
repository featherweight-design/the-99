// Re-reads every deck under the Dec 14, 2026 bracket rules (bracket-rules version 2) and records where each one landed,
// for the rules page's "N of your decks moved" box (rules history R2, P4). Run ONCE per database, after that database's
// bracket_rules_dec26 migration has deployed (it snapshots the old ranges and seeds `cards.game_changer_category`, which fast mana is
// read from).
//
// THE DEPLOY WINDOW. The previous build keeps serving while that migration runs, so a deck it analyzed for the first time then has
// an old-rules reading and no snapshot, and may hold a lone [4] no chip can draw. The run snapshots those first and
// rewrites their [4]s as the migration did, then re-reads them with the rest.
//
//   BACKFILL_TARGET_URL=<url> BACKFILL_TARGET_BRANCH=br-... pnpm db:backfill:rules-moves [--dry-run]
//
// WHAT IT WRITES. Free: no model call, no credit. Each deck goes through the same quiet rebuild a player's own visit
// starts (`readStoredReading`): only a clean, legal deck whose list is the one it last analyzed takes a range, its notice
// marks, date and pin are kept (so the deck's Bracket rules notice still shows), and the reading is replaced only when
// an older PROFILE_VERSION wrote it. Then `bracket_rules_moves.to_permits` takes the range the deck now holds. A deck
// edited since (short, dirty, or any read that is not fresh) gets no new range, and the page leaves it out: its reading
// is rebuilt stale from the list it analyzed (`rebuildStale`), and an edit, not the rules, is what moved it.
//
// FAILS CLOSED, the `pull:staging` rule: the target is never defaulted, and the database must report exactly the
// branch the caller named, by `neon.branch_id`, or the run exits 2 having read and written nothing. `--dry-run` counts,
// writes nothing, and is the first run on every database. Idempotent: only rows with no new range are touched.
import "./lib/env.mjs";
import "./lib/target-as-database.mjs";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { readCatalogGeneration } from "../src/lib/cache/catalog-generation";
import { resolveFlagsStrict } from "../src/lib/flags/snapshot";
import { loadDeckProfile } from "../src/lib/profile/load";
import { readStoredReading } from "../src/lib/profile/stored";
import { PROFILE_VERSION } from "../src/lib/profile/version";

neonConfig.webSocketConstructor = ws;

const url = process.env.BACKFILL_TARGET_URL;
const named = process.env.BACKFILL_TARGET_BRANCH;
const dryRun = process.argv.includes("--dry-run");
if (!url || !named) {
  console.error("BACKFILL_TARGET_URL and BACKFILL_TARGET_BRANCH are both required and never defaulted.");
  process.exit(2);
}

async function main() {
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const [{ branch }] = (await pool.query("select current_setting('neon.branch_id', true) as branch")).rows as { branch: string | null }[];
    if (branch !== named) {
      console.error(`refusing: the database reports branch ${branch ?? "(unknown)"}, not ${named}. Nothing was read or written.`);
      process.exitCode = 2;
      return;
    }
    const hasTable = (await pool.query("select to_regclass('public.bracket_rules_moves') is not null as ok")).rows[0]?.ok === true;
    if (!hasTable) {
      console.error("refusing: bracket_rules_moves is not here yet. Run it after this database's bracket_rules_dec26 migration.");
      process.exitCode = 2;
      return;
    }
    const categorized = Number((await pool.query(
      "select count(*)::int as n from cards where game_changer_category is not null",
    )).rows[0]?.n ?? 0);
    if (categorized === 0) {
      console.error("refusing: no card has a game_changer_category yet. Run a catalog refresh first, or fast mana reads as nothing.");
      process.exitCode = 2;
      return;
    }

    const gaps = Number((await pool.query(
      "select count(*)::int as n from deck_profiles p where p.profile_version < $1 and not exists (select 1 from bracket_rules_moves m where m.deck_id = p.deck_id)",
      [PROFILE_VERSION],
    )).rows[0]?.n ?? 0);
    console.log(`${gaps} old readings written during the deploy have no snapshot yet.`);
    if (!dryRun) {
      await pool.query(
        `insert into bracket_rules_moves (deck_id, user_id, rules_version, from_permits, from_fingerprint)
         select deck_id, user_id, 2, permits, fingerprint from deck_profiles where profile_version < $1
         on conflict (deck_id) do nothing`,
        [PROFILE_VERSION],
      );
      // The migration's rewrite, again, for what the old build wrote after it ran.
      await pool.query("update deck_profiles set permits = array[4,5] where permits = array[4]");
      await pool.query("update deck_suggestion_items set bracket_after = array[4,5] where bracket_after = array[4]");
    }

    const pending = (await pool.query(
      "select deck_id, user_id from bracket_rules_moves where rules_version = 2 and to_permits is null order by user_id, deck_id",
    )).rows as { deck_id: string; user_id: string }[];
    console.log(`${pending.length} decks have no new range yet (${categorized} cards carry a game changer category).`);
    if (dryRun) {
      console.log("dry run: nothing written.");
      return;
    }

    let reread = 0;
    let left = 0;
    let failed = 0;
    const flagsOf = new Map<string, NodeJS.ProcessEnv>();
    for (const row of pending) {
      try {
        // The owner's switches, as their own visit would resolve them (`check:flag-reads`).
        let env = flagsOf.get(row.user_id);
        if (!env) {
          env = await resolveFlagsStrict(row.user_id);
          flagsOf.clear();
          flagsOf.set(row.user_id, env);
        }
        const owner = env;
        const reading = await readStoredReading(row.deck_id, row.user_id, {
          generation: readCatalogGeneration,
          compute: (deckId, userId) => loadDeckProfile(deckId, userId, owner),
          env: owner,
        });
        // An edited deck's reading is rebuilt STALE (`rebuildStale`), over the list it analyzed and still clean when the
        // row predates `dirty`: its move is the edit's, never the rules', so it takes no new range.
        if (!reading?.fresh) {
          left += 1;
          continue;
        }
        const written = await pool.query(
          `update bracket_rules_moves m set to_permits = p.permits
             from deck_profiles p
            where m.deck_id = $1 and p.deck_id = m.deck_id and p.user_id = m.user_id and p.profile_version = $2
              and m.to_permits is null
              -- The list the old range read, still clean: a deck edited since moved by its edit, not by the rules.
              and p.fingerprint = m.from_fingerprint and not p.dirty`,
          [row.deck_id, PROFILE_VERSION],
        );
        if (written.rowCount) reread += 1;
        else left += 1;
      } catch (error) {
        failed += 1;
        console.warn(`deck ${row.deck_id}: not re-read: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const moved = Number((await pool.query(
      "select count(*)::int as n from bracket_rules_moves where rules_version = 2 and to_permits is not null and to_permits <> from_permits",
    )).rows[0]?.n ?? 0);
    console.log(`re-read ${reread}, left on their old reading ${left}, failed ${failed}. ${moved} decks moved in all.`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => process.exit());
