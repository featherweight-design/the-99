// `pnpm db:copy:strategies [--dry-run]`: publish staging's `commander_strategies` to production through the catalog copy harness
// (`scripts/lib/catalog-copy.ts`): the named target, one source snapshot, and one target transaction under the `catalog-ingest`
// lock with the catalog stamp written in it. Reads CATALOG_COPY_SOURCE_URL, CATALOG_COPY_TARGET_URL and
// CATALOG_COPY_TARGET_BRANCH, the same three variables every copy reads.
//
// The whole table is replaced, less any strategy the TARGET's own cards no longer fit (`strategyMisfit`): a builder keeps these
// cards, so one that is missing, banned or off color there is never installed. An empty source refuses.
import "./lib/env.mjs";
import { inArray } from "drizzle-orm";
import { cards, commanderStrategies } from "../src/db/schema";
import { strategyMisfit, type CatalogCard } from "../src/lib/commander-strategies/load-rule";
import { CopyRefused, publishOnTarget, readSourceSnapshot, runCopyMain, withCopyPair, type CopyDb, type CopyTx } from "./lib/catalog-copy";

type Row = typeof commanderStrategies.$inferSelect;

async function fitting(db: CopyDb | CopyTx, rows: Row[]): Promise<{ fits: Row[]; misfits: string[] }> {
  const ids = [...new Set(rows.flatMap((r) => [r.commanderOracleId, r.partnerOracleId, r.hingeOracleId, ...r.cards.map((c) => c.oracleId)]))].filter((id) => id !== null);
  const found: CatalogCard[] = await db.select({
    oracleId: cards.oracleId, name: cards.name, colorIdentity: cards.colorIdentity, commanderLegal: cards.commanderLegal,
  }).from(cards).where(inArray(cards.oracleId, ids));
  const at = new Map(found.map((c) => [c.oracleId, c]));
  const fits: Row[] = [];
  const misfits: string[] = [];
  for (const r of rows) {
    const why = strategyMisfit(r, at);
    if (why) misfits.push(`${r.id}: ${why}`);
    else fits.push({ ...r, hingeOracleId: r.hingeOracleId && at.has(r.hingeOracleId) ? r.hingeOracleId : null });
  }
  return { fits, misfits };
}

runCopyMain(() => withCopyPair(async ({ source, sourceUrl, target, sourceBranch, targetBranch, dryRun }) => {
  console.log(`copy strategies: ${sourceBranch} -> ${targetBranch}${dryRun ? " (dry run)" : ""}`);
  const rows = await readSourceSnapshot({ source, sourceUrl }, (tx) => tx.select().from(commanderStrategies));
  console.log(`source holds ${rows.length} strategies`);
  if (rows.length === 0) throw new CopyRefused("the source holds no strategies");

  const refit = async (db: CopyDb | CopyTx) => {
    const plan = await fitting(db, rows);
    if (plan.fits.length === 0) throw new CopyRefused("no strategy fits the target's cards");
    return plan;
  };
  let plan = await refit(target);
  if (!dryRun) {
    await publishOnTarget(target, async (tx) => {
      plan = await refit(tx);
      await tx.delete(commanderStrategies);
      // Under Postgres's limit of 65,535 parameters a statement.
      for (let i = 0; i < plan.fits.length; i += 500) await tx.insert(commanderStrategies).values(plan.fits.slice(i, i + 500));
    });
  }
  for (const m of plan.misfits) console.log(`  left out ${m}`);
  console.log(`${dryRun ? "Would install" : "Installed"} ${plan.fits.length}, left out ${plan.misfits.length}.`);
}));
