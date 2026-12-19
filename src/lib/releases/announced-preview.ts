/**
 * The admin preview's Announced stage (Set release addendum R2, A4): before the street date there is no release page,
 * so the stage draws the shipped doors a reader meets that day, as the admin's own reads give them on the pinned day:
 * What's new's Commander decklists item for the release's sets, and Precons' Announced row for them. Reads only; the
 * admin's own feed choices and dismissals apply, as for any reader.
 */
import { announcedSetAnchor } from "../announcements/early-list";
import { loadHomeFeed, type FeedView } from "../feed/home";
import { filterAnnounced, type AnnouncedMatch } from "../precons/arrivals";
import { loadUpcomingPayload } from "../precons/announced-read";
import type { Store } from "../stores/rows";
import type { ReleaseRecord } from "./records";

export type AnnouncedPreview = { post: FeedView | null; matches: AnnouncedMatch[] };

/** The release's decklists item: a Commander decklists post whose See the lists opens one of its sets. Pure. */
export function releaseDecklistsItem(items: readonly FeedView[], record: ReleaseRecord): FeedView | null {
  const anchors = record.codes.map((c) => `#${announcedSetAnchor(c)}`);
  return items.find((v) => v.kind === "commander-decklists" && v.href !== null && anchors.some((a) => v.href!.endsWith(a))) ?? null;
}

/** The Announced rows for the release's sets, unfiltered, in the group's order. Pure. */
export function releaseAnnouncedMatches(matches: readonly AnnouncedMatch[], record: ReleaseRecord): AnnouncedMatch[] {
  return matches.filter((m) => record.codes.includes(m.set.code));
}

export async function loadAnnouncedPreview(userId: string, record: ReleaseRecord, asOf: Date, env: NodeJS.ProcessEnv, store: Store): Promise<AnnouncedPreview> {
  const [feed, upcoming] = await Promise.all([loadHomeFeed(userId, env, asOf, undefined, store), loadUpcomingPayload(userId, asOf, env)]);
  const items = feed && feed.chosen ? [...(feed.lead ? [feed.lead] : []), ...feed.items] : [];
  const all = filterAnnounced(upcoming.sets, upcoming.commanders, { q: "", colours: [] }, upcoming.early ?? {}, upcoming.names ?? {});
  return { post: releaseDecklistsItem(items, record), matches: releaseAnnouncedMatches(all, record) };
}
