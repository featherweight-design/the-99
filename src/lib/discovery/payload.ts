// `/discover`'s cached payload, read by the page and by `/api/discovery-fields` through ONE loader.
//
// `unstable_cache` keys an entry on its key parts AND the function it wraps, so the page and the
// route reach the same entry only by calling the same function. The entry holds EVERY column for
// every row and is keyed on the sort, the reader's role basis and hidden set (`discoveryKey`), never on the URL's
// search, colours or sets: the page cuts the draw columns down to its own first window after reading it
// (`cutToWindow`), so no request's window ever reaches an entry another request shares.
import { cachePageForUser } from "../cache/page-cache";
import { packJson, unpackJson } from "../cache/packed";
import { labelGeneration } from "../labels/generation";
import { encodeDiscovery, type EncodedDiscovery } from "./encode";
import { loadHiddenIds } from "../commanders/hidden";
import { discoveryKey, loadDiscoveryWithIds } from "./list";
import { perfRead } from "../perf/timing";
import type { RoleBasis } from "../profile/build";
import type { Store } from "../stores/rows";

export type DiscoveryPayload = { encoded: EncodedDiscovery; oracleIds: string[]; basis: RoleBasis; fellBack: boolean };

/**
 * `env` is the reader's resolved switches (`requestFlags`): the key and the load decide the role
 * basis from the same one, so an entry is never filed under a basis it was not counted by.
 *
 * The entry carries the basis it was COUNTED by (`basis`), which the page hands the view and the
 * fields route checks against the basis a batch asks for. A payload counted by the classifier only
 * because the label read failed is served and never filed (admin PR 6d-2): stored under the labels
 * key, it would be served as the labels' ranking until the ceiling.
 *
 * Saved on the reader's data stamp and its own code (`cachePageForUser`, `CODE_KEYED_PAGES`), so a release that leaves the
 * ranking alone leaves the list alone. The label generation is in the key because a label build moves no catalog stamp;
 * with it unreadable the list is served and not saved. Packed, as `/commanders`' is and for its reason.
 */
export async function loadDiscoveryPayload(
  userId: string,
  sort: "fit" | "new",
  env: NodeJS.ProcessEnv,
  /** The reader's store (`readerStoreForPage`): it prices the rows and is part of the key. */
  store: Store = "manapool",
): Promise<DiscoveryPayload> {
  // Read BEFORE the cached call and handed to both the key and the load, so an entry is only ever filed
  // under the hidden set it was built from (`hiddenSetKey`, hide follow-up D1).
  const [hiddenIds, labels] = await Promise.all([
    perfRead("discovery.hidden", () => loadHiddenIds(userId)),
    labelGeneration(),
  ]);
  const packed = await cachePageForUser(userId, "discover", [...discoveryKey(sort, hiddenIds, store), `labels:${labels}`], async (resolved) => {
    const { list, oracleIds, basis, fellBack } = await loadDiscoveryWithIds(userId, { sort, hiddenIds, store }, resolved);
    const payload: DiscoveryPayload = { encoded: encodeDiscovery(list), oracleIds, basis, fellBack };
    return { value: packJson(payload), store: labels !== undefined && !fellBack };
  }, env, { unstamped: "tag" });
  return unpackJson<DiscoveryPayload>(packed);
}
