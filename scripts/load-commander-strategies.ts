// `pnpm db:load:strategies <file.json>... [--dry-run]`: store the less obvious strategies written for commanders
// (`commander_strategies`) on STAGING. `pnpm db:copy:strategies` takes them to production. Calls no model.
//
// The files hold what the writing and its check answered, one entry per commander (`WrittenCommander`). They stay out of this
// repository. `planStrategies` decides what is stored and names everything it leaves out. A commander in the files has its rows
// replaced; any other commander's are left alone. All of it in one transaction.
//
// FAILS CLOSED on its target: `STRATEGIES_TARGET_BRANCH` is never defaulted and must equal the database's `neon.branch_id`, or
// it exits 2 having written nothing.
//
// Over HTTPS (`neon-http`), so it also runs where only Neon's API host can be reached.
import { requireEnv } from "./lib/env.mjs";
import { PRODUCTION_BRANCH } from "./lib/scratch-branch.mjs";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import type { BatchItem } from "drizzle-orm/batch";
import { cards, catalogRefreshes, CATALOG_ROW_ID, commanderStrategies } from "../src/db/schema";
import { catalogByName, planStrategies, type WrittenCommander } from "../src/lib/commander-strategies/load-rule";

/** Under Postgres's limit of 65,535 parameters a statement. */
const chunks = <T>(all: readonly T[], size = 500): T[][] => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));

async function main() {
  const env = requireEnv(["DATABASE_URL", "STRATEGIES_TARGET_BRANCH"]);
  const dryRun = process.argv.includes("--dry-run");
  const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (files.length === 0) throw new Error("name at least one file");

  const db = drizzle(neon(env.DATABASE_URL));
  const { rows: [branch] } = await db.execute<{ id: string | null }>(sql`select current_setting('neon.branch_id', true) as id`);
  if (branch?.id !== env.STRATEGIES_TARGET_BRANCH) {
    console.error(`load-commander-strategies: refusing. This database is ${branch?.id ?? "unknown"}, STRATEGIES_TARGET_BRANCH is ${env.STRATEGIES_TARGET_BRANCH}.`);
    process.exit(2);
  }

  if (branch.id === PRODUCTION_BRANCH) {
    console.error("load-commander-strategies: refusing production. `pnpm db:copy:strategies` publishes there.");
    process.exit(2);
  }

  const written = files.flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as WrittenCommander[]);
  const catalog = await db.select({
    oracleId: cards.oracleId, name: cards.name, colorIdentity: cards.colorIdentity, commanderLegal: cards.commanderLegal,
  }).from(cards);
  const { commanders, rows, refused } = planStrategies(written, catalogByName(catalog));
  for (const r of refused) console.log(`  ${r}`);

  const wholeDecks = rows.filter((r) => r.kind === "build").length;
  console.log(`${written.length} commanders read, ${rows.length} strategies to store (${wholeDecks} whole decks). ${refused.length} notes above on what was left out.`);
  if (dryRun || commanders.length === 0) return;

  const [first, ...rest]: BatchItem<"pg">[] = [
    ...commanders.map((c) => db.delete(commanderStrategies).where(and(
      eq(commanderStrategies.commanderOracleId, c.commanderOracleId),
      c.partnerOracleId === null ? isNull(commanderStrategies.partnerOracleId) : eq(commanderStrategies.partnerOracleId, c.partnerOracleId),
    ))),
    ...chunks(rows).map((part) => db.insert(commanderStrategies).values(part)),
    // The stamp every catalog write leaves, so a page cached on the catalog reads the new rows.
    db.insert(catalogRefreshes).values({ id: CATALOG_ROW_ID, refreshedAt: new Date() })
      .onConflictDoUpdate({ target: catalogRefreshes.id, set: { refreshedAt: sql`excluded.refreshed_at` } }),
  ];
  await db.batch([first!, ...rest]);
  console.log("stored");
}

main().then(() => process.exit(0), (err) => {
  console.error(err);
  process.exit(1);
});
