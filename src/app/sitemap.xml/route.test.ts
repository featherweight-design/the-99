import { beforeEach, describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({ env: {} as Record<string, string> }));
const load = vi.hoisted(() => ({ parts: vi.fn(), paths: vi.fn() }));
vi.mock("../../lib/flags/snapshot", () => ({ resolveFlags: async () => flags.env }));
vi.mock("../../lib/public/sitemap", async (orig) => ({
  ...(await orig<typeof import("../../lib/public/sitemap")>()),
  readSitemapParts: load.parts,
  readSitemapPaths: load.paths,
}));

import { landingCopy } from "../../lib/copy/landing";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { GET as index } from "./route";
import { GET as part } from "../sitemaps/[file]/route";
import { GET as llms } from "../llms.txt/route";

const request = new Request("http://localhost:3000/x");
const file = (name: string) => part(request, { params: Promise.resolve({ file: name }) });

beforeEach(() => {
  flags.env = { PUBLIC_PAGES_ENABLED: "true", PUBLIC_LANDING_ENABLED: "true" };
  load.parts.mockReset().mockResolvedValue([{ kind: "cards", page: 1 }]);
  load.paths.mockReset().mockResolvedValue(["/card/sol-ring-6ad8011d3471"]);
});

describe("the sitemap routes", () => {
  it("answer XML the CDN may keep", async () => {
    for (const res of [await index(request), await file("cards-1.xml")]) {
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/^application\/xml/);
      expect(res.headers.get("cache-control")).toContain("s-maxage");
    }
  });

  it("name the feature pages in the site's own file, and only while they are on for everyone", async () => {
    expect(await (await file("site-1.xml")).text()).not.toContain("/new");
    flags.env.FEATURE_POSTS_ENABLED = "true";
    const xml = await (await file("site-1.xml")).text();
    expect(xml).toContain("/new/card-scanning<");
    expect(xml).not.toContain("/new/lore<");
    expect(await (await file("cards-1.xml")).text()).not.toContain("/new");
  });

  it("are a 404 while the public pages are off, and read nothing", async () => {
    flags.env = { PUBLIC_LANDING_ENABLED: "true" };
    for (const res of [await index(request), await file("cards-1.xml"), await llms(request)]) expect(res.status).toBe(404);
    expect(load.parts).not.toHaveBeenCalled();
    expect(load.paths).not.toHaveBeenCalled();
  });

  it("are a 404 for an unknown file and a page past the end", async () => {
    expect((await file("decks-1.xml")).status).toBe(404);
    expect(load.paths).not.toHaveBeenCalled();
    load.paths.mockResolvedValue(null);
    expect((await file("cards-9.xml")).status).toBe(404);
  });
});

describe("/llms.txt", () => {
  it("answers plain text that links the sitemap, and is a 404 while the landing is off", async () => {
    const res = await llms(request);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    const text = await res.text();
    expect(text).toMatch(/^# The 99\n/);
    expect(text).toContain("/sitemap.xml)");
    expect(text).not.toMatch(/undefined|\[object/);
    expect(text).not.toContain(landingCopy.guidedTool.tip);
    flags.env.PRECON_UPGRADE_ENABLED = "true";
    expect(await (await llms(request)).text()).toContain(landingCopy.guidedTool.tip);
    expect(await (await llms(request)).text()).not.toContain(openSignUpCopy.anyone);
    flags.env.OPEN_SIGN_UP_ENABLED = "true";
    expect(await (await llms(request)).text()).toContain(openSignUpCopy.anyone);
    flags.env = { PUBLIC_PAGES_ENABLED: "true" };
    expect((await llms(request)).status).toBe(404);
  });
});
