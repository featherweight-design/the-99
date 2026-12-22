import { desc, inArray } from "drizzle-orm";

import { db } from "../../db";
import { guidedBuilds } from "../../db/schema";
import { UPGRADE_REAP_MS } from "../precons/upgrade/constants";
import { GUIDED_LINE_HOURS } from "./constants";

/**
 * What a deck's tile shows of its newest guided run (G6): `running` while pending, `short` for a run refunded for falling short,
 * `failed` for a failed one. A finished run that kept its charge, a run older than the line's day, and a deck with no run are all
 * absent. `startedAt` is the run's `created_at`, the clock the running line counts from, and `strategyLabel` is the X in
 * `Sharpening toward X` (`Building toward X` for a drafted v2 run, `draft`; absent on a payload cached before it). Nothing else about the run rides the list payload: the page's own window reads the rest.
 */
export type GuidedTile = { startedAt: Date; status: "running" | "short" | "failed"; strategyLabel: string; draft?: boolean };

/** Whether a tile still draws a run: a pending one until the reaper's limit, past which it is dead, and a short or failed one for its day. */
export function guidedTileLive({ status, startedAt }: Pick<GuidedTile, "status" | "startedAt">, now: number): boolean {
  return now - startedAt.getTime() < (status === "running" ? UPGRADE_REAP_MS : GUIDED_LINE_HOURS * 3_600_000);
}

/** The newest run per deck among `deckIds`, filtered to the ones a tile draws. Keyed by deck id. The `user_data_touch` trigger on `guided_builds` keeps the cached list honest. */
export async function loadGuidedTiles(deckIds: readonly string[], now = Date.now()): Promise<Map<string, GuidedTile>> {
  const out = new Map<string, GuidedTile>();
  if (deckIds.length === 0) return out;
  const rows = await db
    .selectDistinctOn([guidedBuilds.deckId], {
      deckId: guidedBuilds.deckId, strategyLabel: guidedBuilds.strategyLabel, status: guidedBuilds.status, refunded: guidedBuilds.refunded, createdAt: guidedBuilds.createdAt, kind: guidedBuilds.kind,
    })
    .from(guidedBuilds)
    .where(inArray(guidedBuilds.deckId, [...deckIds]))
    .orderBy(guidedBuilds.deckId, desc(guidedBuilds.createdAt));
  for (const r of rows) {
    const startedAt = new Date(r.createdAt);
    const status = r.status === "pending" ? "running" : r.status === "failed" ? "failed" : r.refunded ? "short" : null;
    if (!status) continue;
    if (!guidedTileLive({ status, startedAt }, now)) continue;
    out.set(r.deckId, { startedAt, status, strategyLabel: r.strategyLabel, draft: r.kind === "draft" });
  }
  return out;
}
