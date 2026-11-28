// The commander index copy's spec, shared by `db:copy:index` and `probe:catalog-copy`. See
// copy-index.ts, and plan `2026-09-28-card-data-replicate.md` §3b.
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import {
  commanderPairSupport,
  commanderPairSupportCards,
  commanderSupport,
  commanderSupportCards,
  commanderThemeSupport,
  commanderThemeSupportCards,
  decks,
  edhrecCache,
  formatStaples,
  identityComposition,
} from "../../src/db/schema";
import { INDEX_FINAL_PHASE, labelsOf, latestBuild, phaseOf } from "../../src/lib/catalog/builds";
import { refreshRetiredEdhrecPages, type EdhrecPageRefresh } from "../../src/lib/edhrec/client";
import { canonicalPair } from "../../src/lib/edhrec/pair";
import { LEGAL_PAIR_FLOOR } from "../../src/lib/edhrec/pair-enumerate";
import { roleTargetsPublishable } from "../../src/lib/edhrec/role-targets";
import { clearPersistedScoresIn } from "../../src/lib/edhrec/seed-index";
import { readLabelRoleBasis } from "../../src/lib/labels/read";
import { copyTable, CopyRefused, type CopySpec, type CopyTx } from "./catalog-copy";

/**
 * The three prose columns are NOT the index's. `db:copy:prose` installs them, behind an input-hash
 * check this copy does not make, so a row both sides hold keeps the target's sentence.
 */
export const PROSE_COLUMNS = ["prose", "prose_input_hash", "prose_prompt_version"] as const;

type Support = Omit<typeof commanderSupport.$inferSelect, "prose" | "proseInputHash" | "prosePromptVersion">;

export type IndexSnapshot = {
  support: Support[];
  supportCards: (typeof commanderSupportCards.$inferSelect)[];
  pairs: (typeof commanderPairSupport.$inferSelect)[];
  pairCards: (typeof commanderPairSupportCards.$inferSelect)[];
  /** Theme pages (engine plan A3). Empty is legitimate: a source built before the theme pass. */
  themes: (typeof commanderThemeSupport.$inferSelect)[];
  themeCards: (typeof commanderThemeSupportCards.$inferSelect)[];
  staples: (typeof formatStaples.$inferSelect)[];
  composition: (typeof identityComposition.$inferSelect)[];
  /** The newest index build's label fingerprint (`labelsOf`), read in the same snapshot. */
  labelFingerprint: string | null;
  /**
   * The source's cached EDHREC pages its own index has not retired: the build refreshed them from
   * the pages it scored, or a live read fetched them since. Not a replaced table: `publish` lays
   * them only over the target's rows this copy retires (`refreshRetiredEdhrecPages`).
   */
  cachePages: EdhrecPageRefresh[];
};

/**
 * The cards the label pass read: every card an `ok` commander or `ok` pair lists, as
 * `deriveAndWriteRoleTargets` selects them. Pure.
 */
export function labelledCards(s: Pick<IndexSnapshot, "support" | "supportCards" | "pairs" | "pairCards">): string[] {
  const okCommanders = new Set(s.support.filter((r) => r.synergyState === "ok").map((r) => r.commanderOracleId));
  const okPairs = new Set(s.pairs.filter((r) => r.synergyState === "ok").map((r) => `${r.commanderOracleId}|${r.partnerOracleId}`));
  return [...new Set([
    ...s.supportCards.filter((c) => okCommanders.has(c.commanderOracleId)).map((c) => c.oracleId),
    ...s.pairCards.filter((c) => okPairs.has(`${c.commanderOracleId}|${c.partnerOracleId}`)).map((c) => c.oracleId),
  ])];
}

/**
 * The copy replaces the theme tables whole, so a source holding far fewer theme pages than the target
 * would wipe the target's: a staging build whose theme walk stopped early, or one built before the
 * theme pass. Refused under half the target's count. A target with none (the first copy) refuses
 * nothing. Pure on its counts; `targetThemeRefusal` reads the target's.
 */
export function themeCopyRefusal(sourceThemes: number, targetThemes: number): string | null {
  if (targetThemes === 0 || sourceThemes * 2 >= targetThemes) return null;
  return `the source holds ${sourceThemes} theme pages against the target's ${targetThemes}; ` +
    "a whole-table replace would drop most of them (a stopped or pre-theme build?)";
}

async function targetThemeRefusal(target: NonNullable<Parameters<typeof readLabelRoleBasis>[1]>, s: IndexSnapshot): Promise<string | null> {
  const res = await target.execute(sql`select count(*)::int as n from ${commanderThemeSupport}`);
  return themeCopyRefusal(s.themes.length, Number((res.rows[0] as { n?: number } | undefined)?.n ?? 0));
}

/**
 * Why the target's labels may not receive this build's `label_*`, or null. The build recorded the
 * role sets it derived them from; the target's own labels must give the same sets over the same
 * cards, or production's decks would be counted from one label set and measured against targets
 * derived from another. A build with no label fingerprint wrote no `label_*`, so there is nothing
 * to check. Pure.
 */
async function targetLabelRefusal(
  target: Parameters<typeof readLabelRoleBasis>[1],
  s: IndexSnapshot,
): Promise<string | null> {
  if (s.labelFingerprint === null) return null;
  const listed = labelledCards(s);
  // The build's own reader, on the target: the label sets, and each unlabeled card by its fallback role.
  return labelRefusal(s.labelFingerprint, (await readLabelRoleBasis(listed, target)).fingerprint);
}

export function labelRefusal(built: string | null, target: string): string | null {
  if (built === null) return null;
  return built === target ? null
    : `the target's labels give different role sets than the build derived label_* from ` +
      `(built ${built}, target ${target}); copy the labels and rebuild, or wait for an open label trial to be judged. A build recorded ` +
      `before 2026-11-10 hashes unlabeled cards in an older format and always refuses: rebuild on staging`;
}

/** A table's columns keyed by property, less the ones named by their SQL name. */
function columnsWithout(table: PgTable, exclude: readonly string[]): Record<string, PgColumn> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).filter(([, c]) => !exclude.includes(c.name)),
  );
}

/** `set` for an upsert that takes every column but the key and `exclude` from the incoming row. */
function takeIncoming(table: PgTable, key: readonly string[], exclude: readonly string[]): Record<string, SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([, c]) => !key.includes(c.name) && !exclude.includes(c.name))
      .map(([k, c]) => [k, sql.raw(`excluded."${c.name}"`)]),
  );
}

/** Insert in statements under Postgres's 65,535-parameter limit. */
async function insertAll<T extends PgTable>(
  tx: CopyTx,
  table: T,
  rows: T["$inferInsert"][],
  onConflict?: { target: PgColumn[]; set: Record<string, SQL> },
): Promise<void> {
  if (rows.length === 0) return;
  const per = Math.max(1, Math.floor(60_000 / Object.keys(rows[0]).length));
  for (let i = 0; i < rows.length; i += per) {
    const q = tx.insert(table).values(rows.slice(i, i + per));
    await (onConflict ? q.onConflictDoUpdate(onConflict) : q);
  }
}

const SUPPORT_KEY = ["commander_oracle_id"];
const PAIR_KEY = ["commander_oracle_id", "partner_oracle_id"];


/**
 * The source's cached EDHREC pages its own index has not retired (`fetched_at >= computed_at`), as
 * JSON text. A retired source page is older than the index the copy carries, so it is left out.
 */
export function sourceCachePages(tx: Pick<CopyTx, "select">) {
  return tx
    .select({ commanderOracleId: edhrecCache.commanderOracleId, pageJson: sql<string>`${edhrecCache.payload}::text` })
    .from(edhrecCache)
    .innerJoin(commanderSupport, sql`${commanderSupport.commanderOracleId} = ${edhrecCache.commanderOracleId}`)
    .where(sql`${edhrecCache.fetchedAt} >= ${commanderSupport.computedAt}`);
}

/**
 * Publish step 6. The copied `computed_at` retires every target page fetched before it, and the
 * target's owners would each wait on live EDHREC for every commander they own. The source's
 * unretired pages are that snapshot or newer, so they replace the target's retired rows, stamped
 * with the copied `computed_at`. Update only: a commander only the target caches has no source
 * page and still refetches on its next read.
 *
 * In a savepoint, and a failure is logged, never thrown: the refresh only saves the next reads a
 * live fetch, so it never rolls back the index it follows. A failed statement would otherwise
 * abort the whole publish transaction.
 */
export async function refreshTargetCache(
  tx: Pick<CopyTx, "transaction">,
  pages: EdhrecPageRefresh[],
  log: (line: string) => void = console.log,
): Promise<number> {
  try {
    const refreshed = await tx.transaction((sp) => refreshRetiredEdhrecPages(sp, pages));
    log(`edhrec cache: ${refreshed} retired target pages refreshed from ${pages.length} source pages`);
    return refreshed;
  } catch (err) {
    log(`edhrec cache: not refreshed (${err instanceof Error ? err.message : String(err)}); ` +
      `the target's retired pages refetch on their next read`);
    return 0;
  }
}

export const indexCopySpec: CopySpec<IndexSnapshot> = {
  kind: "index",
  tables: [
    copyTable("commander_support", commanderSupport, PROSE_COLUMNS),
    copyTable("commander_support_cards", commanderSupportCards),
    copyTable("commander_pair_support", commanderPairSupport),
    copyTable("commander_pair_support_cards", commanderPairSupportCards),
    copyTable("commander_theme_support", commanderThemeSupport),
    copyTable("commander_theme_support_cards", commanderThemeSupportCards),
    copyTable("format_staples", formatStaples),
    copyTable("identity_composition", identityComposition),
  ],
  readSource: async (tx) => ({
    support: (await tx.select(columnsWithout(commanderSupport, PROSE_COLUMNS)).from(commanderSupport)) as unknown as Support[],
    supportCards: await tx.select().from(commanderSupportCards),
    pairs: await tx.select().from(commanderPairSupport),
    pairCards: await tx.select().from(commanderPairSupportCards),
    themes: await tx.select().from(commanderThemeSupport),
    themeCards: await tx.select().from(commanderThemeSupportCards),
    staples: await tx.select().from(formatStaples),
    composition: await tx.select().from(identityComposition),
    labelFingerprint: labelsOf((await latestBuild(tx, "index"))?.report ?? null),
    cachePages: await sourceCachePages(tx),
  }),
  // The builders' own refusals, on what the snapshot holds: an index with no `ok` commander, role
  // targets reaching under ROLE_TARGET_FLOOR of the ok commanders or (when any pair is ok) of the ok
  // pairs, fewer pairs than LEGAL_PAIR_FLOOR, and an empty staples derivation. An empty composition is legitimate (`db:build:staples` publishes
  // one), so it is not a floor.
  // The index is two steps, and between them the newest row is an ok `index` phase over the
  // PREVIOUS staples and composition. Only a build whose last step, staples, finished is whole.
  buildAccepted: (build) => {
    const phase = phaseOf(build.report);
    return phase === INDEX_FINAL_PHASE ? null
      : `the newest index build is its ${phase ?? "unmarked"} step; staples has not finished after it, ` +
        "so the source holds a new index over the previous staples";
  },
  floors: (s) => {
    const below: string[] = [];
    const ok = s.support.filter((r) => r.synergyState === "ok");
    if (ok.length === 0) below.push("no ok commander in commander_support");
    const derived = ok.filter((r) => r.avgRamp !== null).length;
    if (!roleTargetsPublishable(derived, ok.length)) below.push(`role targets on ${derived} of ${ok.length} ok commanders`);
    // The pair half of the same refusal; no ok pair at all is legitimate, as the builder says.
    const okPairs = s.pairs.filter((r) => r.synergyState === "ok");
    const pairDerived = okPairs.filter((r) => r.avgRamp !== null).length;
    if (okPairs.length > 0 && !roleTargetsPublishable(pairDerived, okPairs.length)) {
      below.push(`role targets on ${pairDerived} of ${okPairs.length} ok pairs`);
    }
    if (s.pairs.length < LEGAL_PAIR_FLOOR) below.push(`pairs ${s.pairs.length} < ${LEGAL_PAIR_FLOOR}`);
    if (s.staples.length === 0) below.push("format_staples is empty");
    return below;
  },
  describe: (s) =>
    `${s.support.length} commanders · ${s.supportCards.length} support cards · ${s.pairs.length} pairs · ` +
    `${s.pairCards.length} pair cards · ${s.themes.length} theme pages · ${s.themeCards.length} theme cards · ` +
    `${s.staples.length} staples · ${s.composition.length} compositions · ${s.cachePages.length} cached EDHREC pages`,
  // Before the dry-run return, so `--dry-run` reports a label mismatch or a theme wipe the real copy
  // would refuse. Both are checked again under the lock, in `publish`.
  targetRefusal: async (target, s) => (await targetLabelRefusal(target, s)) ?? (await targetThemeRefusal(target, s)),
  publish: async (tx, s) => {
    // 0 · The labels and the theme count again, UNDER the lock: a copy landing since the preflight is
    // either seen here or lands after this transaction.
    const refusal = (await targetLabelRefusal(tx, s)) ?? (await targetThemeRefusal(tx, s));
    if (refusal) throw new CopyRefused(refusal);

    // 1 · Scores are scored against the index, so the old ones go in the same transaction.
    await clearPersistedScoresIn(tx);

    // 2 · A pair a TARGET deck holds that the source lacks. The copy is exact, so such a pair's row
    // is DELETED with the rest of what the source does not hold, and it is reported here. The
    // source's builder sweeps every pair `canPair` forms, so a pair missing from it is one the app
    // cannot form; a production-only index dispatch would last only until the next copy.
    const sourcePairs = new Set(s.pairs.map((p) => `${p.commanderOracleId}|${p.partnerOracleId}`));
    const built = await tx
      .selectDistinct({ a: decks.commanderOracleId, b: decks.partnerOracleId })
      .from(decks)
      .where(sql`${decks.partnerOracleId} is not null`);
    // Deduplicated AFTER canonicalizing: decks holding a pair as A/B and as B/A are one pair.
    const gap = [...new Map(built
      .map((r) => canonicalPair(r.a, r.b!))
      .map((p) => [`${p.commanderOracleId}|${p.partnerOracleId}`, p] as const)).values()]
      .filter((p) => !sourcePairs.has(`${p.commanderOracleId}|${p.partnerOracleId}`));
    console.log(gap.length === 0
      ? "pairs: every pair the target's decks hold is in the copy"
      : `pairs: ${gap.length} pair(s) the target's decks hold are not in the copy: ` +
        gap.map((p) => `${p.commanderOracleId}+${p.partnerOracleId}`).join(", "));

    // 3 · The card lists are replaced whole, so clear them before their parents move. Theme pages are
    // replaced whole too: they carry nothing target-only, and a header upsert would never cascade them
    // away, so a theme the source dropped would outlive it on the target.
    await tx.delete(commanderPairSupportCards);
    await tx.delete(commanderSupportCards);
    await tx.delete(commanderThemeSupportCards);
    await tx.delete(commanderThemeSupport);

    // 4 · Headers: delete what the source lacks, upsert the rest, prose left where it is. Exact,
    // because `readIndexGeneration` keys on max(computed_at) and a target-only row could pin it.
    const ids = s.support.map((r) => r.commanderOracleId);
    await tx.delete(commanderSupport)
      .where(sql`not (${commanderSupport.commanderOracleId} = any(${sql.param(ids)}::uuid[]))`);
    await insertAll(tx, commanderSupport, s.support, {
      target: [commanderSupport.commanderOracleId],
      set: takeIncoming(commanderSupport, SUPPORT_KEY, PROSE_COLUMNS),
    });

    const as = s.pairs.map((p) => p.commanderOracleId);
    const bs = s.pairs.map((p) => p.partnerOracleId);
    await tx.delete(commanderPairSupport).where(sql`(${commanderPairSupport.commanderOracleId}, ${commanderPairSupport.partnerOracleId})
      not in (select * from unnest(${sql.param(as)}::uuid[], ${sql.param(bs)}::uuid[]))`);
    await insertAll(tx, commanderPairSupport, s.pairs, {
      target: [commanderPairSupport.commanderOracleId, commanderPairSupport.partnerOracleId],
      set: takeIncoming(commanderPairSupport, PAIR_KEY, []),
    });

    // 5 · Refill the card lists, and replace the two derived tables.
    await insertAll(tx, commanderSupportCards, s.supportCards);
    await insertAll(tx, commanderPairSupportCards, s.pairCards);
    // After the headers they hang from.
    await insertAll(tx, commanderThemeSupport, s.themes);
    await insertAll(tx, commanderThemeSupportCards, s.themeCards);
    await tx.delete(formatStaples);
    await insertAll(tx, formatStaples, s.staples);
    await tx.delete(identityComposition);
    await insertAll(tx, identityComposition, s.composition);

    // 6 · The copied `computed_at` retires every target page fetched before it (Hugh's bug).
    await refreshTargetCache(tx, s.cachePages);
  },
};
