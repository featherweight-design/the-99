"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "../../lib/auth";
import { isAvail, writeCommandersAvail } from "../../lib/commanders/avail-pref";
import { revalidateUserLists } from "../../lib/cache/user-lists";
import { loadBuiltCommanderIds } from "../../lib/decks/built";
import { loadBuiltNameMatches, loadBuiltSlugs } from "../../lib/commanders/built-matches";
import { loadNameMatches } from "../../lib/discovery/candidates";
import { classifyMatches, type ExcludedMatch } from "../../lib/discovery/excluded-match";
import { loadDiscoveryPool } from "../../lib/discovery/list";
import { loadPlaceCounts, type CommanderCounts } from "../../lib/commanders/counts";
import { deleteAllScores } from "../../lib/recs/store";
import { hideCommander, isHideable, loadHiddenIds, unhideCommander } from "../../lib/commanders/hidden";
import { loadHiddenSlugs, loadOwnedHiddenNameMatches } from "../../lib/commanders/hidden-matches";
import { requestFlags } from "../../lib/flags/request";
import { isUuid } from "../../lib/uuid";

/**
 * Retry action for the commanders recommendations page.
 * Clears the user's persisted scores so the next render recomputes from scratch,
 * refetching any commander whose synergy data was missed during an EDHREC outage.
 * Deleting only the 'degraded' rows would leave a non-empty, non-degraded table —
 * the fast path — and those commanders would drop out of the list for good.
 * Submit via: <form action={retryRecs}><button type="submit">Retry</button></form>
 */
export async function retryRecs() {
  const userId = await requireUserId();
  await deleteAllScores(userId);
  revalidateUserLists(userId);
  revalidatePath("/commanders");
  // A recompute can reorder the list, and slugs carry rank-order dedup suffixes,
  // so cached detail pages go stale too.
  revalidatePath("/commanders/[slug]", "page");
}

/**
 * The commanders a name search matched that the SERVER removed from the list:
 * built, hidden by the player, below the floor, or never measurable.
 *
 * It answers the one question the client cannot: those rows are absent from the
 * payload, so a search that finds nothing on screen cannot tell "nothing is
 * called that" from "it is here, and something is holding it back". Rows the
 * colour pips or the join mode removed are deliberately not its business — the
 * client holds them and can say so without asking.
 *
 * One request per SETTLED query, never per keystroke: it re-derives the pool,
 * which is the same read the ranking does.
 *
 * Null when the query matches more names than the lookup classifies. The caller
 * reads it as the failed round trip reads its own: an unanswered question, and
 * nothing on screen may then claim to speak for the whole index.
 */
export async function findExcludedMatches(
  query: string,
  opts: { sort: "fit" | "new" },
): Promise<ExcludedMatch[] | null> {
  const userId = await requireUserId();
  const trimmed = query.trim();
  // A one-character query matches most of the index and answers nothing worth a
  // round trip; an empty one is not a search at all.
  if (trimmed.length < 2) return [];

  const { collection } = await loadDiscoveryPool(userId);
  const collectionIds = collection.map((c) => c.oracleId);
  const [matches, builtOracleIds, hiddenIds] = await Promise.all([
    // One oracle-id set and no second aggregate, exactly as `loadDiscovery`
    // asks it: the lane scores the whole collection, so the two support counts
    // would be the same count.
    loadNameMatches(trimmed, collectionIds),
    loadBuiltCommanderIds(userId),
    // Beside the built ids, and for their reason: a hidden commander left the list
    // on the server, so only the server can say it is there.
    loadHiddenIds(userId),
  ]);
  if (matches === null) return null;

  const classified = classifyMatches(matches, {
    sort: opts.sort,
    builtOracleIds,
    hiddenOracleIds: new Set(hiddenIds),
  });
  // A hide on a commander the player owns is For you's to report (`findOwnedExcludedMatches`), and
  // unhiding it would not put it here: Discover lists unowned commanders only. The two lists split the
  // hides on one test, so none is reported twice. Dropped, not reclassified: under `new` a row that is
  // no longer `hidden` would fall to the floor tiers and claim a position it never had.
  const ownedHidden = classified.some((m) => m.cause === "hidden")
    ? await loadOwnedHiddenNameMatches(userId, trimmed)
    : [];
  // Past the cap ownership is unknown, so no hide is claimed: the other causes still answer.
  const owned = ownedHidden === null ? null : new Set(ownedHidden.map((m) => m.oracleId));
  return withPageSlugs(
    userId,
    classified.filter((m) => !(m.cause === "hidden" && (owned === null || owned.has(m.oracleId)))),
    collectionIds,
  );
}

/**
 * For you's half of the same question, asked only when its search matched nothing it holds.
 *
 * For you's other exclusions (the pips, the mode, `Build from`) narrow rows the client already holds, so
 * two things can take a match out of this list where the client cannot see it: a deck the player has
 * built around it, and the player's own hide. Built is the outer cause, as `classifyMatches` ranks it,
 * and the two reads cannot overlap (`loadOwnedHiddenNameMatches` reads unbuilt rows only). The answer is
 * the shape Discover's is, so the same report draws it.
 *
 * One request per settled query, as `findExcludedMatches`; null past either cap, read the same way.
 */
export async function findOwnedExcludedMatches(query: string): Promise<ExcludedMatch[] | null> {
  const userId = await requireUserId();
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Only this list's own population: owned and built (an unowned built commander is Discover's to
  // report), and owned, legal and unbuilt hides (`loadOwnedHiddenNameMatches`). A commander hidden on
  // Discover is not one unhiding would put here, so it is not reported as held.
  const [built, hidden] = await Promise.all([
    loadBuiltNameMatches(userId, trimmed, { ownedOnly: true }),
    loadOwnedHiddenNameMatches(userId, trimmed),
  ]);
  if (built === null || hidden === null) return null;
  // Nothing held is named that: no slug to look for.
  if (built.length === 0 && hidden.length === 0) return [];

  // Every match is owned, so the matched ids stand in for the collection: a slug comes from the
  // persisted scores alone, and the discovery population (unowned only) is never read for it.
  return withPageSlugs(
    userId,
    [
      ...built.map((m) => ({ ...m, cause: "built" as const, pct: null })),
      ...hidden.map((m) => ({ ...m, cause: "hidden" as const, pct: null })),
    ],
    hidden.map((m) => m.oracleId),
  );
}

/** Each `hidden` and `built` match given the slug its page opens at (`loadHiddenSlugs`,
    `loadBuiltSlugs`), or null where no list holds one. Matches of any other cause pass through as
    they are, and with neither cause there is no read at all. */
async function withPageSlugs(
  userId: string,
  matches: ExcludedMatch[],
  collectionIds: string[],
): Promise<ExcludedMatch[]> {
  const hiddenIds = matches.filter((m) => m.cause === "hidden").map((m) => m.oracleId);
  const builtIds = matches.filter((m) => m.cause === "built").map((m) => m.oracleId);
  if (hiddenIds.length === 0 && builtIds.length === 0) return matches;
  const [hiddenSlugs, builtSlugs] = await Promise.all([
    hiddenIds.length > 0
      ? requestFlags(userId).then((env) => loadHiddenSlugs(userId, hiddenIds, collectionIds, env))
      : new Map<string, string>(),
    loadBuiltSlugs(userId, builtIds),
  ]);
  return matches.map((m) =>
    m.cause === "hidden"
      ? { ...m, slug: hiddenSlugs.get(m.oracleId) ?? null }
      : m.cause === "built"
        ? { ...m, slug: builtSlugs.get(m.oracleId) ?? null }
        : m,
  );
}

/**
 * Remember the mode the reader just chose on `/commanders`, so the page opens in it next time its
 * URL names none (Hugh, 2026-09-27). Called on the reader's own flip or Clear (the chassis puts
 * the mode inside Clear's scope), never on a render-time climb-down, so only a choice is saved.
 *
 * The write runs IN the action, not in `after()`. Next runs a page's server actions one at a
 * time, so two quick flips write in the order they were made; two `after()` callbacks carry no
 * such order, and the older choice could land last. Nothing waits on the answer either way (the
 * view fires and forgets), and nothing is revalidated, since the page reads the mode fresh on
 * each request and a render in this action's run would only ship the page back in its reply. A
 * value that is not a mode is dropped at this boundary; the column's check refuses it too.
 */
export async function rememberCommandersAvail(avail: unknown): Promise<void> {
  if (!isAvail(avail)) return;
  const userId = await requireUserId();
  await writeCommandersAvail(userId, avail);
}

/**
 * The Commanders place head's figures (the title line's two and the Hidden tab's count), re-read on a tab switch, on
 * window focus and after a hide or unhide settles: the place's layout does not re-run on a sibling navigation, so a
 * deck built or a collection changed since its first render would leave them stale. The no-cards rule is
 * `loadPlaceCounts`'s, the same one the layout reads.
 */
export async function refreshCommanderCounts(): Promise<CommanderCounts> {
  const userId = await requireUserId();
  return loadPlaceCounts(userId);
}

/**
 * Hide one commander from For you, Discover and Help me choose until the player undoes it.
 *
 * False when the id names no card: not a uuid, or not in the catalog. The row is optimistic, so false is
 * what puts it back and raises the refusal; a database failure throws and reaches the caller the same way.
 *
 * Only the list cache is dropped. A hide changes which rows a list draws, never a slug or a score, so the
 * detail pages and `commander_scores` stay as they are.
 */
export async function hideCommanderAction(oracleId: unknown, restore?: unknown): Promise<boolean> {
  const userId = await requireUserId();
  if (!isUuid(oracleId) || !(await isHideable(oracleId as string))) return false;
  // The Undo of an Unhide hands back the time its unhide was answered with; any other value, or none, is now().
  const at = restoreTime(restore);
  await (at ? hideCommander(userId, oracleId as string, at) : hideCommander(userId, oracleId as string));
  revalidateUserLists(userId);
  return true;
}

/**
 * Undo a hide, from the row's in-place Undo, the Hidden list or the commander page.
 *
 * No card check: removing a row the player owns is safe for any id.
 */
export async function unhideCommanderAction(oracleId: unknown): Promise<boolean> {
  return (await unhideCommanderForUndoAction(oracleId)).ok;
}

/**
 * The Hidden list's Unhide, whose Undo puts the row back exactly as it was (ruling R1): the same write, answered
 * with the removed row's original `hidden_at` (ISO), which the Undo hands back to `hideCommanderAction`. Null where
 * there was no row to remove; that Undo falls back to the row's own `hiddenAt`, which the client already holds.
 */
export async function unhideCommanderForUndoAction(oracleId: unknown): Promise<{ ok: boolean; hiddenAt: string | null }> {
  const userId = await requireUserId();
  if (!isUuid(oracleId)) return { ok: false, hiddenAt: null };
  const hiddenAt = await unhideCommander(userId, oracleId as string);
  revalidateUserLists(userId);
  return { ok: true, hiddenAt: hiddenAt ? hiddenAt.toISOString() : null };
}

/**
 * The earliest time a hide can carry: the day the feature first shipped (`0222_hidden_commanders`, 2026-11-01). No
 * real row is older, so an Undo handing back an earlier time is forged and is dated now(), as a plain hide is.
 */
const RESTORE_FLOOR_MS = Date.parse("2026-11-01T00:00:00Z");

/**
 * The time an Undo restores, back from the client: a parseable date no earlier than the floor, clamped to now when it
 * is later. Anything else is null, and the hide is dated now(). It only orders and dates the reader's own row, so a
 * time inside those bounds needs no proof.
 */
function restoreTime(value: unknown, now: Date = new Date()): Date | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const at = new Date(value);
  if (!Number.isFinite(at.getTime()) || at.getTime() < RESTORE_FLOOR_MS) return null;
  return at.getTime() > now.getTime() ? now : at;
}
