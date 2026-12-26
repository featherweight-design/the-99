import { describe, expect, it } from "vitest";
import { dayAfter, homePost, postSeenKey, seenKeyOf } from "./home-rule";
import { livePosts } from "./posts";

const env = (on: Record<string, string>) => on as unknown as NodeJS.ProcessEnv;
const ON = env({ FEATURE_POSTS_ENABLED: "true" });
const seen = (...ids: string[]) => ({ version: 3, ids });
const newest = livePosts(ON)[0];

describe("homePost", () => {
  it("is the newest post whose feature is on", () => {
    expect(homePost(ON, seen())?.id).toBe(newest.id);
    expect(homePost(env({ FEATURE_POSTS_ENABLED: "true", STRATEGY_IDEAS_ENABLED: "true" }), seen())?.id).toBe("strategies");
  });

  it("is nothing once that one is opened or closed: the one before is never offered instead", () => {
    expect(homePost(ON, seen(postSeenKey(newest)))).toBeNull();
  });

  it("is nothing with the switch off, on a first run, or with no seen state to go by", () => {
    expect(homePost(env({}), seen())).toBeNull();
    expect(homePost(ON, { version: 0, ids: [] })).toBeNull();
    expect(homePost(ON, null)).toBeNull();
  });
});

describe("seenKeyOf", () => {
  it("answers only for a post this reader can open", () => {
    expect(seenKeyOf(newest.slug, ON)).toBe(postSeenKey(newest));
    expect(seenKeyOf(newest.slug, env({}))).toBeNull();
    expect(seenKeyOf("lore", ON)).toBeNull();
    for (const bad of ["nope", null, 3, { slug: newest.slug }]) expect(seenKeyOf(bad, ON)).toBeNull();
  });
});

it("counts the whole of the post's day as before it", () => {
  expect(dayAfter({ day: "2026-12-25" }).toISOString()).toBe("2026-12-26T00:00:00.000Z");
});
