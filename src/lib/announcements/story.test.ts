import { describe, expect, it } from "vitest";
import { isRecent, storyDue, storyPosts, STORY_FETCH_MAX } from "./story";

const NOW = new Date("2027-04-07T12:00:00Z");
const e = (slug: string, lastmod: string | null) => ({ url: `https://magic.wizards.com/en/news/magic-story/${slug}`, lastmod });

describe("Magic Story posts", () => {
  it("keeps one-segment story posts, each once", () => {
    const got = storyPosts([
      e("episode-1", "2027-04-01"),
      { url: "https://magic.wizards.com/en/news/magic-story/episode-1/", lastmod: "2027-04-01" },
      { url: "https://magic.wizards.com/en/news/magic-story", lastmod: "2027-04-01" },
      { url: "https://magic.wizards.com/en/news/announcements/x", lastmod: "2027-04-01" },
      { url: "https://magic.wizards.com/en/news/magic-story/a/b", lastmod: "2027-04-01" },
    ]);
    expect(got).toEqual([{ url: e("episode-1", null).url, lastmod: "2027-04-01", slug: "episode-1" }]);
  });

  it("reads only posts the sitemap dates inside the window", () => {
    expect(isRecent({ lastmod: "2027-03-01" }, NOW)).toBe(true);
    expect(isRecent({ lastmod: "2026-11-01" }, NOW)).toBe(false);
    expect(isRecent({ lastmod: null }, NOW)).toBe(false);
  });

  it("skips stored posts and takes the newest few", async () => {
    const entries = Array.from({ length: 15 }, (_, i) => e(`p${i}`, `2027-03-${String(i + 1).padStart(2, "0")}`));
    const due = await storyDue({ readKnown: async () => [entries[14].url] }, entries, NOW);
    expect(due).toHaveLength(STORY_FETCH_MAX);
    expect(due[0].slug).toBe("p13");
  });
});
