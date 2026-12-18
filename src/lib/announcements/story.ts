/**
 * Magic Story posts in Wizards' sitemap (Lore handoff C2, readiness clarification 3): `/en/news/magic-story/<slug>`,
 * one segment deep. The Announcements ingest records each new one's title and date (`magic_story_posts`), never its
 * words, so Admin › Lore can match it to a set and the set's cards can link to it.
 *
 * Only posts the sitemap dates within `STORY_WINDOW_DAYS` are read, at most `STORY_FETCH_MAX` a run: the archive goes
 * back years, and an old post is no new set's story. `lastmod` moves on any edit, so it is a recency hint, not a date.
 */

export const STORY_WINDOW_DAYS = 120;
export const STORY_FETCH_MAX = 10;

const STORY_URL = /^https:\/\/magic\.wizards\.com\/en\/news\/magic-story\/([^/?#]+)$/;

export type StoryEntry = { url: string; lastmod: string | null; slug: string };
/** `match` is set only for a post stored without being read (`none` when the page is gone); a read post leaves it alone. */
export type StoryPostRecord = { url: string; slug: string; title: string; publishedAt: string; lastmod: string | null; lastFetchedAt: string; match?: "pending" | "none" };

/** The Magic Story posts among sitemap entries, each once, trailing slash dropped. */
export function storyPosts(entries: readonly { url: string; lastmod: string | null }[]): StoryEntry[] {
  const seen = new Set<string>();
  const out: StoryEntry[] = [];
  for (const e of entries) {
    const url = e.url.replace(/\/$/, "");
    const m = STORY_URL.exec(url);
    if (!m || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, lastmod: e.lastmod, slug: m[1] });
  }
  return out;
}

/** Recent enough to read: a `lastmod` inside the window. An entry with no `lastmod` is skipped. */
export function isRecent(entry: { lastmod: string | null }, now: Date): boolean {
  if (!entry.lastmod) return false;
  const at = Date.parse(entry.lastmod);
  return Number.isFinite(at) && now.getTime() - at <= STORY_WINDOW_DAYS * 86_400_000;
}

/** The posts due a read this run: recent, not yet stored, newest first, at most `STORY_FETCH_MAX`. */
export async function storyDue(store: { readKnown(urls: string[]): Promise<string[]> }, entries: readonly { url: string; lastmod: string | null }[], now: Date): Promise<StoryEntry[]> {
  const recent = storyPosts(entries).filter((e) => isRecent(e, now));
  if (recent.length === 0) return [];
  const known = new Set(await store.readKnown(recent.map((e) => e.url)));
  return recent
    .filter((e) => !known.has(e.url))
    .sort((a, b) => Date.parse(b.lastmod!) - Date.parse(a.lastmod!))
    .slice(0, STORY_FETCH_MAX);
}
