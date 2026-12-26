// `pnpm db:copy:precon-overviews [--dry-run]`: install the precon Overviews staging has written onto
// production, through the catalog copy harness (`scripts/lib/catalog-copy.ts`): the named target,
// one source snapshot under the source's `catalog-ingest` lock, and one target transaction under the
// target's, with the catalog stamp written in it. Reads CATALOG_COPY_SOURCE_URL,
// CATALOG_COPY_TARGET_URL and CATALOG_COPY_TARGET_BRANCH, the same three variables every copy reads.
//
// PER ROW, never whole: a source row is installed only when the request the TARGET's own catalog
// builds for that precon (`buildPreconRequest`) hashes to the row's `input_hash`, on the same list
// (`planPreconOverviewCopy`), the `db:copy:prose` rule. The copy is also the target's re-check: an
// installed row its inputs no longer fit is marked not current, so no deck there carries it over.
// Nothing is deleted, and no model is called.
//
// THE READING (small items 5, PR 6a) is the TARGET's own, never copied: each request above is built
// from the precon's reading on the target's catalog, so every row the publish leaves there whose stored
// reading is missing, not current for the target's list, or whose data moved there since gets that
// reading (`planReadingCopy`), with the target's change log head read before the requests were built.
//
// The target's requests are built before the publish transaction, through `src/db`, which this
// points at the target, at the labels role basis (`PRECON_ROLE_BASIS`). The target's catalog
// generation is read before they are built and again under the target's lock, and a moved one refuses
// the publish, so nothing is installed against a catalog the requests were not built from.
import { requireEnv } from "./lib/env.mjs";

const env = requireEnv(["CATALOG_COPY_SOURCE_URL", "CATALOG_COPY_TARGET_URL", "CATALOG_COPY_TARGET_BRANCH"]);
// After the env import, which overrides DATABASE_URL from `.env`: the requests are built through
// `src/db`, and they must be built from the TARGET's catalog. Everything below is imported
// dynamically so it reads this value.
process.env.DATABASE_URL = env.CATALOG_COPY_TARGET_URL;

async function main() {
  const { and, eq, inArray, isNull, ne } = await import("drizzle-orm");
  const { precons, preconSynopses } = await import("../src/db/schema");
  const { catalogLockSql, publishOnTarget, readSourceSnapshot, runCopyMain, withCopyPair } = await import("./lib/catalog-copy");
  const { PRECON_OVERVIEW_CONTRACT, buildPreconRequest, PRECON_ROLE_BASIS } = await import("./lib/precon-overview-request");
  const { CopyRefused } = await import("./lib/catalog-copy");
  const { catalogRefreshes } = await import("../src/db/schema");
  const { sql } = await import("drizzle-orm");
  const { planOf, planPreconOverviewCopy, planReadingCopy } = await import("./lib/precon-overview-copy");
  const { preconReadingColumns } = await import("../src/lib/precons/reading-rule");
  const { generationKey } = await import("../src/lib/cache/catalog-generation");
  const { readLogHead } = await import("../src/lib/notices/log");
  type DeckProfile = import("../src/lib/profile/types").DeckProfile;
  type TargetRequest = import("./lib/precon-overview-copy").TargetRequest;
  type Content = typeof preconSynopses.$inferSelect["content"];

  const contract = PRECON_OVERVIEW_CONTRACT;
  // The labels basis, the build's (`PRECON_ROLE_BASIS`): rows of another basis are neither read nor touched.
  const basis = PRECON_ROLE_BASIS;
  runCopyMain(() => withCopyPair(async ({ source, sourceUrl, target, sourceBranch, targetBranch, dryRun }) => {
    console.log(`copy precon overviews: ${sourceBranch} -> ${targetBranch}${dryRun ? " (dry run)" : ""}`);
    // Only the source's CURRENT rows written by a real model: a stub's fixture never travels.
    const sourceRows = (await readSourceSnapshot({ source, sourceUrl }, (tx) => tx.select({
      file: preconSynopses.preconFile, listFingerprint: preconSynopses.listFingerprint, inputHash: preconSynopses.inputHash,
      model: preconSynopses.model, content: preconSynopses.content, inputTokens: preconSynopses.inputTokens,
      outputTokens: preconSynopses.outputTokens, costMicroUsd: preconSynopses.costMicroUsd,
    }).from(preconSynopses).where(and(eq(preconSynopses.contractVersion, contract), eq(preconSynopses.roleBasis, basis), eq(preconSynopses.current, true), ne(preconSynopses.model, "stub"))))).map((r) => ({ ...r, plan: planOf(r.content.wins) }));
    console.log(`source holds ${sourceRows.length} current Overviews at contract ${contract}, role basis ${basis}`);

    // THE TARGET'S CATALOG GENERATION, read before its requests are built and again under its lock:
    // every catalog write there (an ingest or a copy) stamps it, so an equal stamp means the requests
    // were built from the catalog the publish sees, and a moved one refuses (run the copy again).
    const generationOf = async (q: Pick<typeof target, "select">) => (await q.select({ at: sql<string>`(extract(epoch from ${catalogRefreshes.refreshedAt}) * 1000)::bigint` })
      .from(catalogRefreshes))[0]?.at ?? "none";
    const generation = await generationOf(target);
    // The generation stored with a reading (`reading_catalog`, kept as `deck_profiles.catalog` keeps it; freshness never
    // reads it, see `reading-rule.ts`), and the target's log head, the mark freshness DOES read, both before any reading is built.
    const catalogKey = generationKey(generation === "none" ? null : generation);
    // Read under the target's `catalog-ingest` lock, so no ingest's or rules entry's log row is uncommitted beside a higher one
    // and the head is a watermark; released before the requests are built, so the head is a lower bound on what they see.
    const seenSeq = await target.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '60s'`);
      await tx.execute(catalogLockSql);
      return readLogHead(tx);
    }).catch((err) => {
      console.warn(`copy precon overviews: no log head this run (${err instanceof Error ? err.message : String(err)}): no readings, and rows keep the check mark they had`);
      return null;
    });

    const plain = (await target.select({ file: precons.fileName }).from(precons).where(isNull(precons.twinOf)).orderBy(precons.fileName)).map((r) => r.file);
    const targetRows = (await target.select({
      file: preconSynopses.preconFile, inputHash: preconSynopses.inputHash, current: preconSynopses.current, wins: sql<unknown>`${preconSynopses.content} -> 'wins'`,
      reading: preconSynopses.reading, readingPermits: preconSynopses.readingPermits, readingList: preconSynopses.readingList,
      readingCatalog: preconSynopses.readingCatalog, readingProfileVersion: preconSynopses.readingProfileVersion,
      readingRulesVersion: preconSynopses.readingRulesVersion, readingAnalyzedOracleIds: preconSynopses.readingAnalyzedOracleIds,
      readingSeenSeq: preconSynopses.readingSeenSeq, readingAt: preconSynopses.readingAt,
    }).from(preconSynopses).where(and(eq(preconSynopses.contractVersion, contract), eq(preconSynopses.roleBasis, basis)))).map(({ wins, ...r }) => ({ ...r, plan: planOf(wins) }));
    const requests: TargetRequest[] = [];
    const built = new Map<string, { list: string; profile: DeckProfile; analyzedOracleIds: string[]; head: { partnerOracleId: string | null; cards: { oracleId: string; quantity: number }[] } }>();
    for (const file of plain) {
      const r = await buildPreconRequest(file);
      requests.push(r.ok ? { file, ok: true, list: r.list, hash: r.hash } : { file, ok: false, why: r.why });
      if (r.ok) built.set(file, { list: r.list, profile: r.profile, analyzedOracleIds: r.analyzedOracleIds, head: r.head });
    }
    const plan = planPreconOverviewCopy<Content>({ source: sourceRows, target: targetRows, requests });
    // An unreadable log head is never guessed: no reading is written this run.
    const { preconColumnsMoved } = await import("../src/lib/precons/reading");
    const moved = new Set<string>();
    for (const r of targetRows) {
      const b = built.get(r.file);
      if (b && (await preconColumnsMoved(r, b.list))) moved.add(r.file);
    }
    // The columns each precon gets now, decided before the publish (none for a short list, `deckLegality`).
    const next = new Map([...built].map(([file, b]) => [file, preconReadingColumns({ ...b, catalog: catalogKey, seenSeq: seenSeq ?? 0, at: new Date() })]));
    const readingFiles = seenSeq === null ? [] : planReadingCopy({
      plan, requests, moved, next,
      target: targetRows.map((r) => ({ file: r.file, reading: r })),
    });

    if (!dryRun) {
      await publishOnTarget(target, async (tx) => {
        if ((await generationOf(tx)) !== generation) {
          throw new CopyRefused("the target's catalog moved while the copy built its requests: nothing was written; run the copy again");
        }
        const now = new Date();
        // The check's mark (`checked_seen_seq`): the log head read before any request was built, a lower bound on what
        // the check saw, read under the lock (above). Read before the transaction, since a failed read inside it would abort the publish.
        // Null leaves the column alone: a mark an earlier run wrote is still a lower bound.
        const mark = seenSeq === null ? {} : { checkedSeenSeq: seenSeq };
        for (const r of plan.install) {
          const row = {
            preconFile: r.file, contractVersion: contract, roleBasis: basis, listFingerprint: r.listFingerprint, inputHash: r.inputHash, model: r.model,
            content: r.content, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costMicroUsd: r.costMicroUsd,
            current: true, createdAt: now, checkedAt: now, ...mark,
          };
          await tx.insert(preconSynopses).values(row).onConflictDoUpdate({ target: [preconSynopses.preconFile, preconSynopses.contractVersion, preconSynopses.roleBasis], set: row });
        }
        const at = (files: string[]) => and(eq(preconSynopses.contractVersion, contract), eq(preconSynopses.roleBasis, basis), inArray(preconSynopses.preconFile, files));
        for (const r of plan.replan) await tx.update(preconSynopses).set({ content: r.content, current: true, checkedAt: now, ...mark }).where(at([r.file]));
        if (plan.stale.length > 0) await tx.update(preconSynopses).set({ current: false, checkedAt: now, ...mark }).where(at(plan.stale));
        if (plan.restamp.length > 0) await tx.update(preconSynopses).set({ current: true, checkedAt: now, ...mark }).where(at(plan.restamp));
        // After the installs, so a row this publish created takes its reading in the same transaction.
        for (const file of readingFiles) {
          const b = built.get(file)!;
          await tx.update(preconSynopses).set(preconReadingColumns({ ...b, catalog: catalogKey, seenSeq: seenSeq!, at: now })).where(at([file]));
        }
      });
    }

    const verb = dryRun ? "Would install" : "Installed";
    console.log(
      `${verb} ${plan.install.length}; ${plan.replan.length} given a new How this deck wins; ${plan.fresh} already current; ${plan.restamp.length} current again; ` +
      `${plan.stale.length} marked not current; ${plan.missing.length} with no source row; ${plan.drifted.length} built from inputs the target no longer has; ` +
      `${plan.unbuildable.length} the target cannot build. ${dryRun ? "Would write" : "Wrote"} ${readingFiles.length} reading(s) ` +
      `at the target's catalog generation ${catalogKey}${seenSeq === null ? " (none: the target's change log head was unreadable)" : ""}.`,
    );
    for (const u of plan.unbuildable) console.log(`  cannot build ${u.file}: ${u.why}`);
    if (plan.missing.length + plan.drifted.length > 0) {
      console.log(`Run db:build:precon-overviews on staging, then copy again, for the remaining ${plan.missing.length + plan.drifted.length}.`);
    }
  }));
}

void main();
