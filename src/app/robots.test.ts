import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "./robots";

const PRIVATE = ["/api/", "/join/", "/friend/", "/d/"];
const RULES = [
  { userAgent: "*", allow: "/", disallow: PRIVATE },
  // Its own group replaces the `*` one for it, so the private paths are repeated.
  { userAgent: "AhrefsBot", allow: "/", disallow: [...PRIVATE, "/card/*/opengraph-image", "/commander/*/opengraph-image"], crawlDelay: 30 },
];

describe("robots.txt", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lets crawlers in, keeps them off the API and personal links, and names the sitemap", () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "the-99.dev");
    expect(robots()).toEqual({ rules: RULES, sitemap: "https://the-99.dev/sitemap.xml" });
  });

  it("names no sitemap where the deployment has no domain", () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    expect(robots()).toEqual({ rules: RULES });
  });
});
