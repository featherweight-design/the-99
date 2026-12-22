// `/commanders`' saved list. Its own file, so the build fingerprints the list's code and not the page's
// (`CODE_KEYED_PAGES`), and `check:list-cache` follows what the list reads and nothing the page reads beside it.
import { cachePageForUser } from "../cache/page-cache";
import { packJson, unpackJson } from "../cache/packed";
import { labelGeneration } from "../labels/generation";
import { perfRead } from "../perf/timing";
import { loadHiddenIds } from "./hidden";
import { commanderRankingsKey, loadCommanderRankings, type CommanderRankings } from "./rankings";

/**
 * `env` is the reader's resolved switches (`requestFlags`).
 *
 * The hidden ids are read BEFORE the cached call and key it, and the loader drops exactly those: a build that read the
 * set before a hide or an unhide is filed under the old set's key, which no later request asks for (`hiddenSetKey`,
 * hide follow-up D1). The label generation keys it too: a label build moves no catalog stamp, and roles are counted by
 * label. With it unreadable the list is served and not saved.
 *
 * A ranking counted by the classifier only because the label read failed is served and never filed under the labels
 * key (admin PR 6d-2). Nor is a DEGRADED one (EDHREC missing for a row a reader sees): it
 * recomputes on every visit until it repairs, and each recompute saves the scores, which moves the stamp it would be
 * filed under.
 *
 * Packed (`packed.ts`): `cachePageForUser` files its payload as text inside JSON, which spends more of the 2 MB an entry
 * may take than the plain rows did.
 */
export async function loadRankingsPayload(userId: string, env: NodeJS.ProcessEnv): Promise<CommanderRankings> {
  const [hiddenIds, labels] = await Promise.all([
    perfRead("commanders.hidden", () => loadHiddenIds(userId)),
    labelGeneration(),
  ]);
  const packed = await cachePageForUser(userId, "commanders", [...commanderRankingsKey(hiddenIds), `labels:${labels}`], async (resolved) => {
    const rankings = await loadCommanderRankings(userId, resolved, hiddenIds);
    return { value: packJson(rankings), store: labels !== undefined && !rankings.labelFallback && !rankings.degraded };
  }, env, { unstamped: "tag" });
  return unpackJson<CommanderRankings>(packed);
}
