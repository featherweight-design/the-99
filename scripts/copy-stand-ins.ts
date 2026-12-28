// Installs the stand-ins one database has already read onto another. PAYS NOTHING: it never calls a model and never deletes a
// row (docs/agents/stand-ins-read.md). A row is installed only when it describes the target's own card text (`planCopy`).
import "./lib/env.mjs";
import { sql } from "drizzle-orm";

import { cardStandIns } from "../src/db/schema";
import { planCopy } from "../src/lib/swaps/read-plan";
import { savedInputHash } from "../src/lib/swaps/saved";
import { publishOnTarget, readSourceSnapshot, runCopyMain, withCopyPair, type CopyDb, type CopyPair, type CopyTx } from "./lib/catalog-copy";

type Card = { oracleId: string; name: string; mana_cost: string | null; type_line: string; oracle_text: string | null };

async function main({ source, sourceUrl, target, sourceBranch, targetBranch, dryRun }: CopyPair): Promise<void> {
  console.log(`source branch ${sourceBranch}, target branch ${targetBranch}`);
  const rows = await readSourceSnapshot({ source, sourceUrl }, (tx) => tx.select().from(cardStandIns));
  // Read again INSIDE the locked transaction, so a refresh landing between the two cannot install a list for text the target lost.
  const planFor = async (on: CopyDb | CopyTx) => {
    const cards = await on.execute<Card>(sql`
      select oracle_id as "oracleId", name, mana_cost, type_line, oracle_text
      from cards where oracle_id = any(${sql.param(rows.map((r) => r.oracleId))}::uuid[])`);
    return planCopy(rows, new Map(cards.rows.map((c) => [c.oracleId, savedInputHash(c)])));
  };
  // The schedule's copy only tops up: the first one is by hand, once the full read has been checked on the source.
  if (process.argv.includes("--top-up") && (await target.select({ id: cardStandIns.oracleId }).from(cardStandIns).limit(1)).length === 0) {
    console.log("the target holds no lists yet, and the first copy is by hand: nothing written");
    return;
  }
  const plan = await planFor(target);
  console.log(`  ${rows.length} on the source, ${plan.install.length} to install, ${plan.mismatched} describe other card text`);
  if (dryRun || plan.install.length === 0) { console.log("nothing written"); return; }
  let installed = 0;
  await publishOnTarget(target, async (tx) => {
    const { install } = await planFor(tx);
    installed = install.length;
    for (let i = 0; i < install.length; i += 500) {
      await tx.insert(cardStandIns).values(install.slice(i, i + 500)).onConflictDoUpdate({
        target: cardStandIns.oracleId,
        set: {
          picks: sql`excluded.picks`, model: sql`excluded.model`, promptVersion: sql`excluded.prompt_version`,
          inputHash: sql`excluded.input_hash`, readAt: sql`excluded.read_at`,
        },
      });
    }
  });
  console.log(`installed ${installed}`);
}

runCopyMain(() => withCopyPair(main));
