import { beforeEach, describe, expect, it, vi } from "vitest";

const reader = vi.hoisted(() => ({ userId: null as string | null }));
const flags = vi.hoisted(() => ({ own: {} as Record<string, string>, app: {} as Record<string, string> }));
const hit = vi.hoisted(() => vi.fn(async () => {}));
const yours = vi.hoisted(() => vi.fn(async (): Promise<unknown[]> => []));

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: reader.userId }) }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => flags.own }));
vi.mock("../../lib/flags/snapshot", () => ({ resolveFlags: async () => flags.app }));
vi.mock("../../lib/rate/anon", () => ({ observeAnonymousHit: hit }));
vi.mock("../../lib/news/yours", () => ({ loadYours: yours }));
vi.mock("../../lib/public/site-origin", () => ({ siteOrigin: () => null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("../../components/news/news-frame", () => ({ NewsFrame: () => null }));
vi.mock("../../components/news/news-log", () => ({ NewsLog: () => null }));
vi.mock("../../components/news/news-page", () => ({ NewsPostPage: () => null }));
vi.mock("../../components/news/post-seen", () => ({ PostSeen: () => null }));

import { ALL_POSTS } from "../../lib/news/posts";
import NewsLogRoute, { generateMetadata } from "./page";
import NewsPostRoute from "./[slug]/page";

const ON = { FEATURE_POSTS_ENABLED: "true" };
const at = (slug: string) => NewsPostRoute({ params: Promise.resolve({ slug }) });
const slugOf = (id: string) => ALL_POSTS.find((p) => p.id === id)!.slug;

beforeEach(() => {
  reader.userId = null;
  flags.own = {};
  flags.app = {};
  hit.mockClear();
  yours.mockClear();
});

describe("/new", () => {
  it("answers 404 while the switch is off, and names nothing", async () => {
    await expect(NewsLogRoute()).rejects.toThrow("NOT_FOUND");
    await expect(at(slugOf("scan"))).rejects.toThrow("NOT_FOUND");
    expect(await generateMetadata()).toEqual({});
  });

  it("goes by the reader's own switches signed in, and the app-wide ones signed out", async () => {
    flags.own = ON;
    await expect(NewsLogRoute()).rejects.toThrow("NOT_FOUND");
    reader.userId = "user_1";
    await NewsLogRoute();
    await at(slugOf("scan"));
    expect(hit).not.toHaveBeenCalled();
  });

  it("counts a stranger's read", async () => {
    flags.app = ON;
    await NewsLogRoute();
    await at(slugOf("scan"));
    expect(hit).toHaveBeenCalledTimes(2);
  });

  it("answers 404 for a post whose feature is off, and for no post at all", async () => {
    flags.app = ON;
    await expect(at(slugOf("strategies"))).rejects.toThrow("NOT_FOUND");
    await expect(at("nope")).rejects.toThrow("NOT_FOUND");
  });

  it("reads the reader's decks only for the strategies post, and draws it without them when that read fails", async () => {
    reader.userId = "user_1";
    flags.own = { ...ON, STRATEGY_IDEAS_ENABLED: "true" };
    await at(slugOf("scan"));
    expect(yours).not.toHaveBeenCalled();
    yours.mockRejectedValueOnce(new Error("down"));
    await at(slugOf("strategies"));
    expect(yours).toHaveBeenCalledTimes(1);
  });
});
