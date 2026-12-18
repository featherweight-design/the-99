import { describe, expect, it } from "vitest";
import { runAnnouncementsIngest, type IngestAlert, type IngestStore, type StoryStore } from "./ingest";
import type { StoryPostRecord } from "./story";
import { SITEMAP_URL } from "./sitemap";
import { fixture } from "./__fixtures__/load";

const STORY = (slug: string) => `https://magic.wizards.com/en/news/magic-story/${slug}`;
const ANN = "https://magic.wizards.com/en/news/announcements/x-y";
const sitemap = (urls: [string, string][]) =>
  `<urlset>${[...urls, [ANN, "z"] as [string, string]].map(([u, m]) => `<url><loc>${u}</loc><lastmod>${m}</lastmod></url>`).join("")}</urlset>`;

const emptyStore = (): IngestStore => ({
  readKnown: async () => [{ url: ANN, contentfulId: "c", title: "t", lastmod: "z", kind: "wizards-news", publishedAt: "2026-01-01T00:00:00.000Z", parseStatus: "ok", firstSeenAt: "2026-01-01T00:00:00.000Z" }],
  readCatalog: async () => [],
  save: async () => {},
  readUnmatched: async () => [],
  saveMatches: async () => {},
  stampCatalog: async () => {},
});

async function run(story: StoryStore | undefined, pages: Record<string, { status: number; text: string }>) {
  const calls: string[] = [];
  const alerts: IngestAlert[] = [];
  const sleeps: number[] = [];
  const report = await runAnnouncementsIngest({
    fetchText: async (url) => {
      calls.push(url);
      return pages[url] ?? { status: 404, text: "" };
    },
    store: emptyStore(),
    story,
    alert: (a) => alerts.push(a),
    now: () => new Date("2026-11-20T12:00:00.000Z"),
    sleep: async (ms) => void sleeps.push(ms),
    delayMs: 1500,
  });
  return { calls, alerts, sleeps, report };
}

function storyStore(known: string[] = []) {
  const saved: StoryPostRecord[] = [];
  const store: StoryStore = { readKnown: async (urls) => urls.filter((u) => known.includes(u)), save: async (p) => void saved.push(p) };
  return { store, saved };
}

describe("the Magic Story pass", () => {
  it("reads a new recent post's title and date, and skips old and stored ones", async () => {
    const { store, saved } = storyStore([STORY("stored")]);
    const { calls, report, alerts } = await run(store, {
      [SITEMAP_URL]: { status: 200, text: sitemap([[STORY("new"), "2026-11-13T00:00:00.000Z"], [STORY("old"), "2025-01-01T00:00:00.000Z"], [STORY("stored"), "2026-11-10T00:00:00.000Z"]]) },
      [STORY("new")]: { status: 200, text: fixture("collecting-nauctis-the-sunken-realm.html") },
    });
    expect(calls).toEqual([SITEMAP_URL, STORY("new")]);
    expect(alerts).toEqual([]);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ url: STORY("new"), slug: "new", lastmod: "2026-11-13T00:00:00.000Z" });
    expect(saved[0].title.length).toBeGreaterThan(0);
    expect(saved[0].match).toBeUndefined();
    expect(report.stories).toBe(1);
  });

  it("keeps a page that will not parse for an admin, dismisses a gone page, and retries a server error", async () => {
    const { store, saved } = storyStore();
    const { alerts, report, sleeps } = await run(store, {
      [SITEMAP_URL]: { status: 200, text: sitemap([[STORY("bad"), "2026-11-13T00:00:00.000Z"], [STORY("gone"), "2026-11-12T00:00:00.000Z"], [STORY("down"), "2026-11-11T00:00:00.000Z"]]) },
      [STORY("bad")]: { status: 200, text: "<html></html>" },
      [STORY("down")]: { status: 503, text: "" },
    });
    expect(saved).toMatchObject([
      { url: STORY("bad"), title: "bad", match: "pending", publishedAt: "2026-11-13T00:00:00.000Z" },
      { url: STORY("gone"), match: "none" },
    ]);
    expect(alerts).toEqual([
      { kind: "parse-failed", url: STORY("bad"), reason: "no-payload" },
      { kind: "fetch-failed", url: STORY("down"), status: 503 },
    ]);
    expect(report).toMatchObject({ stories: 0, failed: 3 });
    expect(sleeps).toEqual([1500, 1500]);
  });

  it("alerts once and still reads the announcements when the pass throws", async () => {
    const broken: StoryStore = { readKnown: async () => { throw new Error("relation does not exist"); }, save: async () => {} };
    const { alerts } = await run(broken, { [SITEMAP_URL]: { status: 200, text: sitemap([[STORY("new"), "2026-11-13T00:00:00.000Z"]]) } });
    expect(alerts).toEqual([{ kind: "story-failed" }]);
  });

  it("is skipped with no story store, and the report leaves the count out", async () => {
    const { calls, report } = await run(undefined, { [SITEMAP_URL]: { status: 200, text: sitemap([[STORY("new"), "2026-11-13T00:00:00.000Z"]]) } });
    expect(calls).toEqual([SITEMAP_URL]);
    expect(report).not.toHaveProperty("stories");
  });
});
