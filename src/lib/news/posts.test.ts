import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newsPostsCopy } from "../copy/news-posts";
import { ALL_POSTS, livePosts, NEWS_POSTS } from "./posts";
import { SHOTS } from "./shots";

const env = (on: Record<string, string>) => on as unknown as NodeJS.ProcessEnv;

describe("the feature posts", () => {
  it("has an entry for every post's words, and as many steps and places as the words name", () => {
    expect(Object.keys(NEWS_POSTS).sort()).toEqual(Object.keys(newsPostsCopy).sort());
    for (const p of ALL_POSTS) {
      expect(p.steps.length, p.id).toBe(p.copy.steps.length);
      expect(p.where.length, p.id).toBe(p.copy.where.length);
    }
  });

  it("gives each its own address, newest first", () => {
    expect(new Set(ALL_POSTS.map((p) => p.slug)).size).toBe(ALL_POSTS.length);
    const days = ALL_POSTS.map((p) => p.day);
    expect(days).toEqual([...days].sort().reverse());
    for (const p of ALL_POSTS) expect(p.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("has a file for every picture at both widths, and no size for one no post draws", () => {
    for (const id of Object.keys(SHOTS)) for (const w of ["p", "d"]) expect(existsSync(`public/news/${id}-${w}.webp`), `${id}-${w}`).toBe(true);
    expect(Object.keys(SHOTS).sort()).toEqual(ALL_POSTS.flatMap((p) => p.steps.flatMap((s) => ("shot" in s ? [s.shot] : []))).sort());
  });

  it("leaves out a post whose feature is off, and draws one with no switch either way", () => {
    const off = livePosts(env({})).map((p) => p.id);
    expect(off).not.toContain("strategies");
    expect(off).not.toContain("lore");
    expect(off).not.toContain("rules");
    expect(off).toContain("scan");
    expect(livePosts(env({ STRATEGY_IDEAS_ENABLED: "true" }))[0].id).toBe("strategies");
  });

  it("names a month the same in every zone", () => {
    expect(ALL_POSTS.find((p) => p.id === "wins")!.month).toBe("December 2026");
  });
});
