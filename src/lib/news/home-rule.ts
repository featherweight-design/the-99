// Which feature page Home announces (`/new`; `docs/agents/feature-posts.md`). Pure, so the page can ask it before any read.
//
// What a reader has opened or closed rides About's seen ids (`user_prefs.about_seen_ids`), as the rules launch's answer does
// (`about/rules-launch.ts`): one more id, which `markAboutVisited` merges and never forgets.

import { isFirstRun, type SeenState } from "../about/visible";
import { featurePostsEnabled } from "./flag";
import { ALL_POSTS, livePosts, type NewsPost } from "./posts";

/** The id written once a reader has opened or closed a post. */
export const postSeenKey = (post: Pick<NewsPost, "id">): string => `new:${post.id}`;

/**
 * The newest post this reader has not opened or closed, or null. Only ever the newest: a reader who closes it is not handed the
 * one before. Nobody on About's first run: to a new account everything is new, and an answer would write an id that ends it.
 */
export function homePost(env: NodeJS.ProcessEnv, seen: SeenState | null): NewsPost | null {
  if (!featurePostsEnabled(env) || !seen || isFirstRun(seen)) return null;
  const post = livePosts(env)[0];
  return post && !seen.ids.includes(postSeenKey(post)) ? post : null;
}

/** The first moment after a post's day, UTC: an account made by then met The 99 without the feature. */
export const dayAfter = (post: Pick<NewsPost, "day">): Date => new Date(Date.parse(`${post.day}T00:00:00Z`) + 86_400_000);

/** The id a post's address writes, or null for one this reader cannot open. */
export function seenKeyOf(slug: unknown, env: NodeJS.ProcessEnv): string | null {
  if (!featurePostsEnabled(env)) return null;
  const post = ALL_POSTS.find((p) => p.slug === slug);
  return post && (post.live?.(env) ?? true) ? postSeenKey(post) : null;
}
